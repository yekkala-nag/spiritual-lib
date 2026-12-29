import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from 'react'
import { createPortal } from 'react-dom'
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Pause,
  Play,
  X,
} from 'lucide-react'

import {
  fetchBookPreview,
  isAbortError,
  preloadNextPreviewPage,
  type BookPreviewData,
  type PreviewPage,
} from '@/lib/book-preview-api'
import {
  BOOK_PREVIEW_CONFIG,
  type BookPreviewConfig,
} from '@/lib/book-preview-config'
import type { Book } from '@/types/library'

export type BookPreviewProps = {
  book: Book | null
  anchorRect: DOMRect | null
  triggerElement: HTMLElement | null
  isHoveringPreview: boolean
  config?: Partial<BookPreviewConfig>
  onClose: (options?: { restoreFocus?: boolean }) => void
  onReadFullBook: (book: Book) => void
  onPointerEnter?: () => void
  onPointerLeave?: () => void
}

type PreviewStatus = 'loading' | 'ready' | 'empty' | 'error'

const DEFAULT_PAGE_WIDTH = 220
const DEFAULT_PAGE_HEIGHT = 296
const CONTROLS_HEIGHT = 44
const VIEWPORT_PADDING = 14
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'

function subscribeReducedMotion(callback: () => void): () => void {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {}
  const mq = window.matchMedia(REDUCED_MOTION_QUERY)
  if (mq.addEventListener) {
    mq.addEventListener('change', callback)
    return () => mq.removeEventListener('change', callback)
  }
  return () => {}
}

function getReducedMotionSnapshot(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false
  return window.matchMedia(REDUCED_MOTION_QUERY).matches
}

function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    () => false,
  )
}

function computeSpreadGeometry(anchorRect: DOMRect | null): {
  overlayStyle: CSSProperties
  pageWidth: number
  pageHeight: number
} {
  if (typeof window === 'undefined') {
    return {
      overlayStyle: { width: DEFAULT_PAGE_WIDTH * 2 },
      pageWidth: DEFAULT_PAGE_WIDTH,
      pageHeight: DEFAULT_PAGE_HEIGHT,
    }
  }

  const vw = window.innerWidth
  const vh = window.innerHeight

  const maxSpreadWidth = Math.max(280, vw - VIEWPORT_PADDING * 2)
  const maxPageWidth = Math.min(250, Math.floor(maxSpreadWidth / 2))
  const baseWidth = anchorRect && anchorRect.width > 0 ? anchorRect.width : DEFAULT_PAGE_WIDTH
  const pageWidth = Math.max(145, Math.min(Math.round(baseWidth), maxPageWidth))

  const maxHeight = Math.max(220, vh - VIEWPORT_PADDING * 2 - CONTROLS_HEIGHT - 16)
  const desiredHeight = Math.round(pageWidth * 1.34)
  const pageHeight = Math.max(210, Math.min(desiredHeight, maxHeight))

  const spreadWidth = pageWidth * 2
  const totalHeight = pageHeight + CONTROLS_HEIGHT

  let left: number
  let top: number

  if (!anchorRect || (anchorRect.width === 0 && anchorRect.height === 0)) {
    left = Math.round((vw - spreadWidth) / 2)
    top = Math.round((vh - totalHeight) / 2)
  } else {
    // Center the 3D open spread directly over the same book card, clamped to viewport.
    const anchorCenterX = anchorRect.left + anchorRect.width / 2
    const anchorCenterY = anchorRect.top + anchorRect.height / 2
    left = Math.round(anchorCenterX - spreadWidth / 2)
    top = Math.round(anchorCenterY - pageHeight / 2)
  }

  left = Math.max(VIEWPORT_PADDING, Math.min(left, vw - spreadWidth - VIEWPORT_PADDING))
  top = Math.max(VIEWPORT_PADDING, Math.min(top, vh - totalHeight - VIEWPORT_PADDING))

  return {
    overlayStyle: {
      top,
      left,
      width: spreadWidth,
    },
    pageWidth,
    pageHeight,
  }
}

function PageContent({
  page,
  side,
  onReadFullBook,
  showReadCta = false,
}: {
  page: PreviewPage
  side: 'left' | 'right'
  onReadFullBook?: () => void
  showReadCta?: boolean
}) {
  return (
    <div className="relative flex h-full flex-col justify-between overflow-hidden px-4 py-4 font-serif text-[#2E241B]">
      {side === 'right' && <div className="book3d-gutter" aria-hidden="true" />}
      <div className="relative z-[2] min-h-0 flex-1 overflow-y-auto pr-1">
        {page.title && (
          <p className="mb-1.5 font-label text-[8px] uppercase tracking-[0.2em] text-[#8B6F2E]">
            {page.title}
          </p>
        )}
        <p className="whitespace-pre-line font-read text-[12px] leading-[1.58] text-[#2F251B]">
          {page.text}
        </p>
      </div>
      <div className="relative z-[2] mt-2 flex items-center justify-between border-t border-[#d8c8a8] pt-1.5">
        <span className="font-label text-[8px] tracking-[0.14em] text-[#7A6850]">
          p. {page.index}
        </span>
        {showReadCta && onReadFullBook && (
          <button
            type="button"
            onClick={onReadFullBook}
            className="pointer-events-auto bg-[#C9A227] px-2 py-0.5 font-label text-[8px] uppercase tracking-[0.14em] text-[#0B0B0C] transition hover:bg-[#E8C87A]"
          >
            Read full
          </button>
        )}
      </div>
    </div>
  )
}

export function BookPreview(props: BookPreviewProps) {
  const config = useMemo<BookPreviewConfig>(
    () => ({ ...BOOK_PREVIEW_CONFIG, ...props.config }),
    [props.config],
  )
  const [retryCount, setRetryCount] = useState(0)

  if (!props.book || !config.enabled || typeof document === 'undefined') {
    return null
  }

  return (
    <BookPreviewPanel
      key={`${props.book.id}-${retryCount}`}
      {...props}
      book={props.book}
      config={config}
      onRetry={() => setRetryCount((n) => n + 1)}
    />
  )
}

type BookSheet = {
  front: PreviewPage
  back?: PreviewPage
}

function BookPreviewPanel({
  book,
  anchorRect,
  triggerElement,
  isHoveringPreview,
  config,
  onClose,
  onReadFullBook,
  onRetry,
  onPointerEnter,
  onPointerLeave,
}: Omit<BookPreviewProps, 'book' | 'config'> & {
  book: Book
  config: BookPreviewConfig
  onRetry: () => void
}) {
  const prefersReducedMotion = usePrefersReducedMotion()
  const panelRef = useRef<HTMLDivElement>(null)

  const [status, setStatus] = useState<PreviewStatus>('loading')
  const [preview, setPreview] = useState<BookPreviewData | null>(null)
  const [currentPage, setCurrentPage] = useState(0)
  const [isPlaying, setIsPlaying] = useState(() => !prefersReducedMotion)
  const [announcement, setAnnouncement] = useState('')

  const pages = useMemo(() => preview?.pages ?? [], [preview])
  const totalPages = pages.length
  const isLastPage = totalPages > 0 && currentPage >= totalPages - 1
  const effectiveIsPlaying = !prefersReducedMotion && isPlaying

  // Pair pages into physical double-sided sheets (right front / left back).
  const sheets = useMemo<BookSheet[]>(() => {
    const result: BookSheet[] = []
    for (let i = 0; i < pages.length; i += 2) {
      result.push({
        front: pages[i],
        back: pages[i + 1],
      })
    }
    return result
  }, [pages])

  // Fetch preview JSON on mount; abort if closed/unmounted before completion.
  useEffect(() => {
    const controller = new AbortController()

    fetchBookPreview(book.id, {
      signal: controller.signal,
      maxPages: config.maxPreviewPages,
      baseUrl: config.previewBaseUrl,
    })
      .then((data) => {
        if (controller.signal.aborted) return
        if (!data || data.pages.length === 0) {
          setStatus('empty')
          setPreview(null)
          return
        }
        setPreview(data)
        setStatus('ready')
      })
      .catch((error: unknown) => {
        if (isAbortError(error) || controller.signal.aborted) return
        setStatus('error')
        setPreview(null)
      })

    return () => {
      controller.abort()
    }
  }, [book.id, config.maxPreviewPages, config.previewBaseUrl])

  // Preload next preview page when current page changes.
  useEffect(() => {
    if (status === 'ready') {
      preloadNextPreviewPage(preview, currentPage)
    }
  }, [currentPage, preview, status])

  // Auto-play timer: pauses while pointer is over preview, stops at last page (no loop).
  useEffect(() => {
    if (
      status !== 'ready' ||
      !effectiveIsPlaying ||
      isHoveringPreview ||
      prefersReducedMotion ||
      isLastPage
    ) {
      return
    }

    const timer = setTimeout(() => {
      setCurrentPage((prev) => {
        const next = Math.min(prev + 1, totalPages - 1)
        if (next >= totalPages - 1) {
          setIsPlaying(false)
        }
        return next
      })
    }, config.pageIntervalMs)

    return () => clearTimeout(timer)
  }, [
    config.pageIntervalMs,
    currentPage,
    effectiveIsPlaying,
    isHoveringPreview,
    isLastPage,
    prefersReducedMotion,
    status,
    totalPages,
  ])

  const announceUserTurn = useCallback((pageIndex: number, count: number) => {
    if (count > 0) {
      setAnnouncement(`Page ${pageIndex + 1} of ${count}`)
    }
  }, [])

  const goPrev = useCallback(() => {
    if (totalPages === 0) return
    setCurrentPage((prev) => {
      const next = Math.max(0, prev - 1)
      if (next !== prev) announceUserTurn(next, totalPages)
      return next
    })
  }, [announceUserTurn, totalPages])

  const goNext = useCallback(() => {
    if (totalPages === 0) return
    setCurrentPage((prev) => {
      const next = Math.min(totalPages - 1, prev + 1)
      if (next !== prev) {
        announceUserTurn(next, totalPages)
        if (next >= totalPages - 1) setIsPlaying(false)
      }
      return next
    })
  }, [announceUserTurn, totalPages])

  const togglePlay = useCallback(() => {
    if (prefersReducedMotion || totalPages <= 1) return
    setIsPlaying((prev) => {
      if (!prev && currentPage >= totalPages - 1) return false
      return !prev
    })
  }, [currentPage, prefersReducedMotion, totalPages])

  // Keyboard navigation while preview is open.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose({ restoreFocus: true })
        return
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        goPrev()
        return
      }
      if (event.key === 'ArrowRight') {
        event.preventDefault()
        goNext()
        return
      }
      if (event.key === ' ' || event.code === 'Space') {
        const target = event.target as HTMLElement | null
        const tag = target?.tagName
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON' || tag === 'A') {
          return
        }
        event.preventDefault()
        togglePlay()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [goNext, goPrev, onClose, togglePlay])

  // Tap/click outside closes the preview (touch & mouse friendly).
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null
      if (!target) return
      if (panelRef.current?.contains(target)) return
      if (triggerElement?.contains(target)) return
      onClose({ restoreFocus: false })
    }

    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [onClose, triggerElement])

  const { overlayStyle, pageWidth, pageHeight } = computeSpreadGeometry(anchorRect)
  const playLabel = effectiveIsPlaying ? 'Pause auto-play' : 'Play auto-play'

  const handleOpenFull = useCallback(() => {
    onClose({ restoreFocus: false })
    onReadFullBook(book)
  }, [book, onClose, onReadFullBook])

  const bookStyle = {
    width: pageWidth,
    height: pageHeight,
    '--book-half-w': `${pageWidth}px`,
  } as CSSProperties

  return createPortal(
    <div
      ref={panelRef}
      role="dialog"
      aria-modal="false"
      aria-label={`Preview of ${book.title}`}
      style={overlayStyle}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
      className="book3d-overlay fixed z-50 flex flex-col items-center gap-3"
    >
      {/* 3D open hardcover book stage */}
      <div className="book3d-stage flex w-full items-center justify-center py-2">
        <div className="book3d" style={bookStyle}>
          {/* Real 3D book geometry */}
          <div className="book3d-desk-shadow" aria-hidden="true" />
          <div className="book3d-spine" aria-hidden="true" />
          <div className="book3d-pages-bottom" aria-hidden="true" />
          <div className="book3d-pages-right" aria-hidden="true" />

          {/* Base right page underneath all flippable sheets */}
          <div className="book3d-base flex flex-col justify-between overflow-hidden px-4 py-4 font-serif text-[#2E241B]">
            <div className="book3d-gutter" aria-hidden="true" />
            {status === 'loading' && (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 text-[#6F5C45]">
                <Loader2 className="h-5 w-5 animate-spin text-[#9C7B1C]" />
                <p className="font-label text-[9px] uppercase tracking-[0.2em]">
                  Loading preview…
                </p>
              </div>
            )}

            {status === 'empty' && (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center text-[#6F5C45]">
                <BookOpen className="h-6 w-6 opacity-60" />
                <p className="font-display text-lg text-[#3B2F23]">No preview available</p>
                <p className="font-read text-xs italic">Open the full book to start reading.</p>
              </div>
            )}

            {status === 'error' && (
              <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center text-[#6F5C45]">
                <p className="font-display text-base text-[#3B2F23]">Unable to load preview</p>
                <button
                  type="button"
                  onClick={onRetry}
                  className="pointer-events-auto border border-[#9C7B1C]/50 px-3 py-1 font-label text-[9px] uppercase tracking-[0.18em] text-[#3B2F23] transition hover:bg-[#9C7B1C]/10"
                >
                  Retry
                </button>
              </div>
            )}

            {status === 'ready' && (
              <>
                <div className="relative z-[2] flex flex-1 flex-col justify-center text-center">
                  <p className="font-label text-[8px] uppercase tracking-[0.2em] text-[#8B6F2E]">
                    End of Preview
                  </p>
                  <p className="mt-2 font-read text-xs italic text-[#5A4834]">
                    Continue reading {book.title} in the full reader.
                  </p>
                </div>
                <div className="relative z-[2] flex justify-center border-t border-[#d8c8a8] pt-2">
                  <button
                    type="button"
                    onClick={handleOpenFull}
                    className="pointer-events-auto bg-[#C9A227] px-3 py-1 font-label text-[9px] uppercase tracking-[0.16em] text-[#0B0B0C] transition hover:bg-[#E8C87A]"
                  >
                    Read full book
                  </button>
                </div>
              </>
            )}

            {/* Auto-play progress line on top edge */}
            {status === 'ready' && !prefersReducedMotion && totalPages > 1 && !isLastPage && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 z-10 h-[2px] bg-[#9C7B1C]/15"
              >
                <div
                  key={currentPage}
                  className="book-preview-progress h-full w-full bg-[#C9A227]"
                  style={{
                    animationDuration: `${config.pageIntervalMs}ms`,
                    animationPlayState:
                      effectiveIsPlaying && !isHoveringPreview ? 'running' : 'paused',
                  }}
                />
              </div>
            )}
          </div>

          {/* Double-sided flippable parchment sheets */}
          {status === 'ready' &&
            sheets.map((sheet, sheetIndex) => {
              const isFlipped = currentPage >= sheetIndex * 2 + 1
              const zIndex = isFlipped ? sheetIndex + 2 : sheets.length - sheetIndex + 2
              const isLastSheetFront = sheetIndex === sheets.length - 1 && !sheet.back

              return (
                <div
                  key={sheet.front.index}
                  className={`book3d-leaf${isFlipped ? ' is-flipped' : ''}`}
                  style={{ zIndex }}
                >
                  {/* Front face (right side when unflipped) */}
                  <div className="book3d-face rounded-r-[3px] bg-[linear-gradient(90deg,#ede0c6_0%,#f6eddc_14%,#f4ead6_100%)] shadow-[1px_0_4px_rgba(0,0,0,0.08)]">
                    <PageContent
                      page={sheet.front}
                      side="right"
                      showReadCta={isLastSheetFront}
                      onReadFullBook={handleOpenFull}
                    />
                    <div className="book3d-leaf-shade" aria-hidden="true" />
                  </div>

                  {/* Back face (left side when flipped) */}
                  <div className="book3d-face book3d-face-back rounded-l-[3px] bg-[linear-gradient(270deg,#e7d8bc_0%,#f5ebda_16%,#f2e6cf_100%)] shadow-[-2px_2px_10px_rgba(0,0,0,0.16)]">
                    {sheet.back ? (
                      <PageContent page={sheet.back} side="left" />
                    ) : (
                      <div className="flex h-full flex-col items-center justify-center p-4 text-center font-serif text-[#8B6F2E]">
                        <span className="text-xs italic opacity-75">{book.title}</span>
                      </div>
                    )}
                  </div>
                </div>
              )
            })}

          {/* Hinged 3D hardcover (front cover + Ex Libris inside endpaper) */}
          <div
            aria-hidden="true"
            className="book3d-leaf book3d-cover-leaf"
            style={{ zIndex: 1 }}
          >
            <div
              className="book3d-face flex flex-col items-center justify-between rounded-r-[4px] px-4 py-5 text-center text-white shadow-[0_12px_28px_rgba(0,0,0,0.48)]"
              style={{ background: book.cover }}
            >
              <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(11,11,12,0.24),rgba(11,11,12,0.44)_50%,rgba(11,11,12,0.78))]" />
              <div className="absolute inset-y-0 left-0 w-[11px] bg-[linear-gradient(90deg,rgba(0,0,0,0.55),rgba(0,0,0,0.18)_45%,rgba(255,255,255,0.2)_70%,transparent)]" />
              <div className="absolute inset-2.5 border border-[#E8C87A]/35" />
              <span className="relative font-label text-[8px] uppercase tracking-[0.24em] text-[#F5E3B3]/85">
                {book.genre}
              </span>
              <div className="relative flex flex-col items-center gap-1.5">
                <span className="line-clamp-4 font-display text-lg leading-tight text-white/95 drop-shadow">
                  {book.title}
                </span>
                <div className="flex items-center gap-1.5 text-[9px] text-[#E8C87A]/75">
                  <span className="h-px w-5 bg-current" />✦<span className="h-px w-5 bg-current" />
                </div>
              </div>
              <div className="relative flex max-w-full flex-col items-center">
                <span className="line-clamp-1 font-read text-[11px] italic text-white/85">
                  {book.author}
                </span>
                <span className="font-label text-[8px] tracking-[0.2em] text-[#E8C87A]/75">
                  {book.year}
                </span>
              </div>
            </div>

            <div className="book3d-face book3d-face-back flex flex-col items-center justify-center rounded-l-[4px] bg-[linear-gradient(135deg,#1d1712_0%,#2a2118_100%)] p-4 text-center font-serif text-[#E8C87A]/80 shadow-[-3px_3px_0_#cbbda0,-12px_16px_32px_rgba(0,0,0,0.5)]">
              <div className="absolute inset-3 border border-[#C9A227]/25" />
              <span className="font-label text-[8px] uppercase tracking-[0.26em] text-[#C9A227]/75">
                Ex Libris
              </span>
              <span className="mt-2 line-clamp-3 font-display text-base leading-tight text-[#F5E3B3]">
                {book.title}
              </span>
              <span className="mt-1 font-read text-[10px] italic text-[#9A948A]">
                {book.year} Edition
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Screen-reader live region: updated ONLY on user-initiated page turns */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      {/* Compact floating control pill beneath the 3D book */}
      <div className="flex items-center gap-1.5 border border-[#C9A227]/40 bg-[#141416]/95 px-2.5 py-1.5 shadow-[0_14px_34px_rgba(0,0,0,0.65)] backdrop-blur">
        <button
          type="button"
          onClick={togglePlay}
          disabled={status !== 'ready' || prefersReducedMotion || isLastPage || totalPages <= 1}
          aria-label={playLabel}
          aria-pressed={effectiveIsPlaying}
          className="flex h-6 w-6 items-center justify-center border border-[#C9A227]/25 text-[#9A948A] transition hover:border-[#C9A227]/60 hover:text-[#E8C87A] disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#C9A227]"
        >
          {effectiveIsPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
        </button>
        <button
          type="button"
          onClick={goPrev}
          disabled={status !== 'ready' || currentPage <= 0}
          aria-label="Previous preview page"
          className="flex h-6 w-6 items-center justify-center border border-[#C9A227]/25 text-[#9A948A] transition hover:border-[#C9A227]/60 hover:text-[#E8C87A] disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#C9A227]"
        >
          <ChevronLeft className="h-3 w-3" />
        </button>
        <span
          aria-label={
            totalPages > 0 ? `Page ${currentPage + 1} of ${totalPages}` : 'No pages'
          }
          className="min-w-[36px] text-center font-label text-[9px] tracking-[0.12em] text-[#E8C87A]"
        >
          {totalPages > 0 ? `${currentPage + 1} / ${totalPages}` : '—'}
        </span>
        <button
          type="button"
          onClick={goNext}
          disabled={status !== 'ready' || isLastPage}
          aria-label="Next preview page"
          className="flex h-6 w-6 items-center justify-center border border-[#C9A227]/25 text-[#9A948A] transition hover:border-[#C9A227]/60 hover:text-[#E8C87A] disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#C9A227]"
        >
          <ChevronRight className="h-3 w-3" />
        </button>
        <div className="mx-0.5 h-4 w-px bg-[#C9A227]/25" aria-hidden="true" />
        <button
          type="button"
          onClick={handleOpenFull}
          aria-label={`Read full book: ${book.title}`}
          className="flex h-6 shrink-0 items-center gap-1 bg-[#C9A227] px-2 font-label text-[9px] uppercase tracking-[0.12em] text-[#0B0B0C] transition hover:bg-[#E8C87A] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#F5E3B3]"
        >
          <BookOpen className="h-3 w-3" />
          <span>Read</span>
        </button>
        <button
          type="button"
          onClick={() => onClose({ restoreFocus: true })}
          aria-label="Close preview"
          className="flex h-6 w-6 shrink-0 items-center justify-center border border-[#C9A227]/25 text-[#9A948A] transition hover:border-[#C9A227]/60 hover:text-[#E8C87A] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#C9A227]"
        >
          <X className="h-3 w-3" />
        </button>
      </div>
    </div>,
    document.body,
  )
}

export default BookPreview
