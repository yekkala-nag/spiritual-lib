import { BOOK_PREVIEW_CONFIG } from './book-preview-config'

export type PreviewPage = {
  index: number
  title?: string
  text: string
  imageUrl?: string
}

export type BookPreviewData = {
  id: string
  pageCount: number
  pages: PreviewPage[]
}

const previewCache = new Map<string, BookPreviewData | null>()
const preloadedImages = new Set<string>()

export function clearBookPreviewCache(): void {
  previewCache.clear()
  preloadedImages.clear()
}

export function getCachedBookPreview(bookId: string): BookPreviewData | null | undefined {
  return previewCache.get(bookId)
}

export function isAbortError(error: unknown): boolean {
  return (
    (error instanceof DOMException && error.name === 'AbortError') ||
    (error instanceof Error && error.name === 'AbortError')
  )
}

/**
 * Fetches the lightweight preview JSON for a single book (first N pages only).
 * Never fetches the full book HTML or PDF.
 * Returns `null` when no preview exists (e.g. 404 or empty payload).
 * Throws on abort or unexpected network/server errors.
 */
export async function fetchBookPreview(
  bookId: string,
  options?: { signal?: AbortSignal; maxPages?: number; baseUrl?: string },
): Promise<BookPreviewData | null> {
  if (previewCache.has(bookId)) {
    return previewCache.get(bookId) ?? null
  }

  const maxPages = options?.maxPages ?? BOOK_PREVIEW_CONFIG.maxPreviewPages
  const baseUrl = (options?.baseUrl ?? BOOK_PREVIEW_CONFIG.previewBaseUrl).replace(/\/$/, '')
  const url = `${baseUrl}/${encodeURIComponent(bookId)}.json`

  const response = await fetch(url, {
    signal: options?.signal,
    headers: { Accept: 'application/json' },
  })

  if (response.status === 404) {
    previewCache.set(bookId, null)
    return null
  }

  if (!response.ok) {
    throw new Error(`Failed to load preview (${response.status})`)
  }

  const raw = (await response.json()) as Partial<BookPreviewData>
  const pages = Array.isArray(raw.pages)
    ? raw.pages
        .filter(
          (page): page is PreviewPage =>
            Boolean(page) && typeof page.text === 'string' && page.text.trim().length > 0,
        )
        .slice(0, maxPages)
    : []

  if (pages.length === 0) {
    previewCache.set(bookId, null)
    return null
  }

  const normalized: BookPreviewData = {
    id: typeof raw.id === 'string' ? raw.id : bookId,
    pageCount: pages.length,
    pages,
  }

  previewCache.set(bookId, normalized)
  return normalized
}

/**
 * Preloads the next preview page (warm image cache if present).
 * Preview text pages are already cached in `previewCache`.
 */
export function preloadNextPreviewPage(
  preview: BookPreviewData | null,
  currentIndex: number,
): void {
  if (!preview) return
  const nextPage = preview.pages[currentIndex + 1]
  if (!nextPage?.imageUrl || preloadedImages.has(nextPage.imageUrl)) return
  if (typeof Image === 'undefined') return

  preloadedImages.add(nextPage.imageUrl)
  const img = new Image()
  img.src = nextPage.imageUrl
}
