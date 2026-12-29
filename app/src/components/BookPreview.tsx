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

const PANEL_MIN_WIDTH = 220
const PANEL_MAX_WIDTH = 340
const PANEL_HEIGHT_ESTIMATE = 420
const VIEWPORT_PADDING = 12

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

function computePanelStyle(anchorRect: DOMRect | null): CSSProperties {
  if (typeof window === 'undefined') {
    return { width: PANEL_MAX_WIDTH }
  }

  const vw = window.innerWidth
  const vh = window.innerHeight

  // Centered fallback when no anchor rect is available.
  if (!anchorRect || (anchorRect.width === 0 && anchorRect.height === 0)) {
    const width = Math.min(PANEL_MAX_WIDTH, vw - VIEWPORT_PADDING * 2)
    const maxHeight = Math.min(PANEL_HEIGHT_ESTIMATE, vh - VIEWPORT_PADDING * 2)
    return {
      top: Math.max(VIEWPORT_PADDING, Math.round((vh - maxHeight) / 2)),
      left: Math.max(VIEWPORT_PADDING, Math.round((vw - width) / 2)),
      width,
      height: maxHeight,
    }
  }

  // Overlay directly on the same book card so neighboring UI is undisturbed.
  const maxWidth = vw - VIEWPORT_PADDING * 2
  const maxHeight = vh - VIEWPORT_PADDING * 2
  const width = Math.min(Math.max(anchorRect.width, PANEL_MIN_WIDTH), PANEL_MAX_WIDTH, maxWidth)
  const height = Math.min(Math.max(anchorRect.height, 260), maxHeight)

  // Center over the anchor's exact position, clamped to stay inside the viewport.
  const centeredLeft = anchorRect.left + (anchorRect.width - width) / 2
  const centeredTop = anchorRect.top + (anchorRect.height - height) / 2
  const left = Math.max(VIEWPORT_PADDING, Math.min(centeredLeft, vw - width - VIEWPORT_PADDING))
  const top = Math.max(VIEWPORT_PADDING, Math.min(centeredTop, vh - height - VIEWPORT_PADDING))

  return {
    top: Math.round(top),
    left: Math.round(left),
    width: Math.round(width),
    height: Math.round(height),
  }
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

  const totalPages = preview?.pages.length ?? 0
  const activePage = preview?.pages[currentPage] ?? null
  const isLastPage = totalPages > 0 && currentPage >= totalPages - 1
  const effectiveIsPlaying = !prefersReducedMotion && isPlaying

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

  // Preload the next preview page when current page changes.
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
      if (!prev && currentPage >= totalPages - 1) {
        return false
      }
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

  const panelStyle = computePanelStyle(anchorRect)
  const playLabel = effectiveIsPlaying ? 'Pause auto-play' : 'Play auto-play'

  return createPortal(
    <div
      ref={panelRef}
      role="dialog"
      aria-modal="false"
      aria-label={`Preview of ${book.title}`}
      style={panelStyle}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
      className="book-preview-panel fixed z-50 flex flex-col border border-[#C9A227]/50 bg-[#141416] text-[#E9E4D8] shadow-[0_24px_64px_rgba(0,0,0,0.78),3px_0_0_#e7dbc2,5px_0_0_#2b2620,7px_0_0_#dfd1b4]"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2 border-b border-[#C9A227]/20 px-3 py-2">
        <div className="min-w-0">
          <p className="truncate font-label text-[8px] uppercase tracking-[0.2em] text-[#C9A227]">
            Preview
          </p>
          <h3 className="line-clamp-1 font-display text-base leading-tight text-[#F5E3B3]">
            {book.title}
          </h3>
        </div>
        <button
          type="button"
          onClick={() => onClose({ restoreFocus: true })}
          aria-label="Close preview"
          className="flex h-6 w-6 shrink-0 items-center justify-center border border-[#C9A227]/25 text-[#9A948A] transition hover:border-[#C9A227]/60 hover:text-[#E8C87A] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#C9A227]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Book page viewport with realistic 3D hinged hardcover opening */}
      <div className="book-physical-stage relative min-h-0 flex-1 bg-[#F2E8D5] text-[#3B2F23]">
        {/* Auto-play progress bar along top edge */}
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

        {/* Deep center gutter shadow along the left spine */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 z-10 w-6 bg-gradient-to-r from-[#2b2016]/28 via-[#3B2F23]/12 to-transparent"
        />

        {/* Dynamic shadow cast across the parchment page as the cover lifts open */}
        {!prefersReducedMotion && (
          <div
            aria-hidden="true"
            className="book-physical-shadow pointer-events-none absolute inset-0 z-20 bg-gradient-to-r from-[#0B0B0C]/65 via-[#0B0B0C]/35 to-transparent"
          />
        )}

        {/* Hinged 3D hardcover leaf (front cover + inside endpaper) */}
        {!prefersReducedMotion && (
          <div
            aria-hidden="true"
            className="book-physical-cover pointer-events-none absolute inset-0 z-30"
          >
            {/* Front face — matches the physical book cover on the shelf */}
            <div
              className="book-physical-face absolute inset-0 flex flex-col items-center justify-between overflow-hidden px-5 py-6 text-center text-white shadow-[4px_0_16px_rgba(0,0,0,0.4)]"
              style={{ background: book.cover }}
            >
              <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(11,11,12,0.28),rgba(11,11,12,0.44)_48%,rgba(11,11,12,0.78))]" />
              <div className="absolute inset-y-0 left-0 w-[12px] bg-[linear-gradient(90deg,rgba(0,0,0,0.52)_0%,rgba(0,0,0,0.18)_45%,rgba(255,255,255,0.16)_68%,transparent_100%)]" />
              <div className="absolute inset-2.5 border border-[#E8C87A]/30" />
              <div className="absolute inset-[14px] border border-white/15" />

              <span className="relative font-label text-[8px] uppercase tracking-[0.26em] text-[#F5E3B3]/85">
                {book.genre}
              </span>
              <div className="relative flex flex-col items-center gap-2">
                <span className="line-clamp-4 font-display text-xl leading-[1.12] text-white/95 drop-shadow-[0_2px_8px_rgba(0,0,0,0.5)]">
                  {book.title}
                </span>
                <div className="flex items-center gap-2 text-[#E8C87A]/75">
                  <span className="h-px w-6 bg-current" />
                  <span className="text-[9px] leading-none">✦</span>
                  <span className="h-px w-6 bg-current" />
                </div>
              </div>
              <div className="relative flex max-w-full flex-col items-center gap-0.5">
                <span className="line-clamp-1 max-w-full font-read text-xs italic text-white/85">
                  {book.author}
                </span>
                <span className="font-label text-[8px] tracking-[0.2em] text-[#E8C87A]/70">
                  {book.year}
                </span>
              </div>
            </div>

            {/* Back face — dark endpaper inside the opened front cover */}
            <div className="book-physical-face book-physical-face-back absolute inset-0 border-r border-[#C9A227]/35 bg-[linear-gradient(135deg,#241c14_0%,#191410_100%)] shadow-[-4px_0_18px_rgba(0,0,0,0.5)]">
              <div className="absolute inset-3 border border-[#C9A227]/20" />
            </div>
          </div>
        )}

        <div className="relative z-[5] flex h-full flex-col overflow-y-auto px-5 py-4">
          {status === 'loading' && (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 py-10 text-[#6F5C45]">
              <Loader2 className="h-5 w-5 animate-spin text-[#9C7B1C]" />
              <p className="font-label text-[10px] uppercase tracking-[0.2em]">
                Loading preview…
              </p>
            </div>
          )}

          {status === 'empty' && (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 py-10 text-center text-[#6F5C45]">
              <BookOpen className="h-6 w-6 opacity-60" />
              <p className="font-display text-lg text-[#3B2F23]">No preview available</p>
              <p className="font-read text-xs italic">Open the full book to start reading.</p>
            </div>
          )}

          {status === 'error' && (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 py-10 text-center text-[#6F5C45]">
              <p className="font-display text-lg text-[#3B2F23]">Unable to load preview</p>
              <button
                type="button"
                onClick={onRetry}
                className="border border-[#9C7B1C]/50 px-3 py-1 font-label text-[9px] uppercase tracking-[0.18em] text-[#3B2F23] transition hover:bg-[#9C7B1C]/10"
              >
                Retry
              </button>
            </div>
          )}

          {status === 'ready' && activePage && (
            <div key={activePage.index} className="book-preview-page flex-1 pb-6">
              {activePage.title && (
                <p className="mb-2 font-label text-[9px] uppercase tracking-[0.2em] text-[#8B6F2E]">
                  {activePage.title}
                </p>
              )}
              <p className="whitespace-pre-line font-read text-[15px] leading-[1.65] text-[#2F251B]">
                {activePage.text}
              </p>
            </div>
          )}
        </div>

        {/* Soft bottom fade so excerpt text tapers gracefully */}
        {status === 'ready' && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-10 bg-gradient-to-t from-[#F2E8D5] via-[#F2E8D5]/75 to-transparent"
          />
        )}
      </div>

      {/* Screen-reader live region: updated ONLY on user-initiated page turns */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-[#C9A227]/20 bg-[#141416] px-2.5 py-2">
        <div className="flex items-center gap-1">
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
            className="min-w-[34px] text-center font-label text-[9px] tracking-[0.12em] text-[#E8C87A]"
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
        </div>

        <button
          type="button"
          onClick={() => {
            onClose({ restoreFocus: false })
            onReadFullBook(book)
          }}
          aria-label={`Read full book: ${book.title}`}
          className="flex h-6 shrink-0 items-center gap-1 bg-[#C9A227] px-2 font-label text-[9px] uppercase tracking-[0.12em] text-[#0B0B0C] transition hover:bg-[#E8C87A] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#F5E3B3]"
        >
          <BookOpen className="h-3 w-3" />
          <span>Read</span>
        </button>
      </div>
    </div>,
    document.body,
  )
}

export default BookPreview
