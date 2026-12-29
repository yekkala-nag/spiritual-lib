export type BookPreviewConfig = {
  /** Feature flag to turn the hover-to-open book preview on or off. */
  enabled: boolean
  /** Delay before hovering on a book opens its preview (ms). */
  hoverOpenDelayMs: number
  /** Delay before leaving both book and preview closes it (ms). */
  closeDelayMs: number
  /** Interval between automatic page turns (ms). */
  pageIntervalMs: number
  /** Maximum number of preview pages fetched and shown. */
  maxPreviewPages: number
  /** Base path for pre-generated per-book preview JSON files. */
  previewBaseUrl: string
}

function readEnabledFlag(): boolean {
  const raw = import.meta.env.VITE_BOOK_PREVIEW_ENABLED
  if (raw === undefined || raw === '') return true
  return raw !== 'false' && raw !== '0'
}

export const BOOK_PREVIEW_CONFIG: BookPreviewConfig = {
  enabled: readEnabledFlag(),
  hoverOpenDelayMs: 400,
  closeDelayMs: 300,
  pageIntervalMs: 4000,
  maxPreviewPages: 5,
  previewBaseUrl: './previews',
}
