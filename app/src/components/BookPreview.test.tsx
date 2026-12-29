import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { BookPreview } from '@/components/BookPreview'
import { useBookPreview } from '@/hooks/use-book-preview'
import { clearBookPreviewCache } from '@/lib/book-preview-api'
import { BOOK_PREVIEW_CONFIG, type BookPreviewConfig } from '@/lib/book-preview-config'
import type { Book } from '@/types/library'

const SAMPLE_BOOKS: Book[] = [
  {
    id: 'book-alpha',
    title: 'Alpha Tome',
    author: 'Author One',
    genre: 'Spirituality',
    year: 1901,
    pages: 100,
    rating: 4.8,
    description: 'First sample book.',
    cover: 'linear-gradient(145deg, #111, #333)',
    accent: '#c9a227',
    readerUrl: '/book-alpha.html',
  },
  {
    id: 'book-beta',
    title: 'Beta Tome',
    author: 'Author Two',
    genre: 'Spirituality',
    year: 1902,
    pages: 120,
    rating: 4.7,
    description: 'Second sample book.',
    cover: 'linear-gradient(145deg, #222, #444)',
    accent: '#4a8585',
    readerUrl: '/book-beta.html',
  },
]

const SAMPLE_PREVIEW_PAYLOAD = {
  id: 'book-alpha',
  pageCount: 3,
  pages: [
    { index: 1, title: 'Chapter I', text: 'First preview page content.' },
    { index: 2, title: 'Chapter I', text: 'Second preview page content.' },
    { index: 3, title: 'Chapter II', text: 'Third and final preview page.' },
  ],
}

function mockMatchMedia(reducedMotion = false) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)' ? reducedMotion : false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  })
}

function ShelfHarness({
  config,
  onReadFullBook = vi.fn(),
}: {
  config?: Partial<BookPreviewConfig>
  onReadFullBook?: (book: Book) => void
}) {
  const preview = useBookPreview(config)

  return (
    <div>
      {SAMPLE_BOOKS.map((book) => (
        <button
          key={book.id}
          type="button"
          data-testid={`book-${book.id}`}
          onPointerEnter={(event) => preview.scheduleOpen(book, event.currentTarget)}
          onPointerLeave={() => preview.scheduleClose()}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              preview.openBook(book, event.currentTarget)
            }
          }}
        >
          {book.title}
        </button>
      ))}
      <BookPreview
        book={preview.activeBook}
        anchorRect={preview.anchorRect}
        triggerElement={preview.triggerElement}
        isHoveringPreview={preview.isHoveringPreview}
        config={preview.config}
        onClose={preview.closePreview}
        onReadFullBook={onReadFullBook}
        onPointerEnter={preview.handlePreviewPointerEnter}
        onPointerLeave={preview.handlePreviewPointerLeave}
      />
    </div>
  )
}

async function flushPromises() {
  await act(async () => {
    await Promise.resolve()
    await Promise.resolve()
  })
}

describe('BookPreview', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    clearBookPreviewCache()
    mockMatchMedia(false)
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => SAMPLE_PREVIEW_PAYLOAD,
      }),
    )
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('does not open or fetch when sweeping quickly across a book', async () => {
    render(<ShelfHarness />)
    const trigger = screen.getByTestId('book-book-alpha')

    fireEvent.pointerEnter(trigger)
    act(() => {
      vi.advanceTimersByTime(BOOK_PREVIEW_CONFIG.hoverOpenDelayMs - 100)
    })
    fireEvent.pointerLeave(trigger)
    act(() => {
      vi.advanceTimersByTime(1000)
    })

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('opens after 400 ms hover and fetches preview JSON once', async () => {
    render(<ShelfHarness />)
    const trigger = screen.getByTestId('book-book-alpha')

    fireEvent.pointerEnter(trigger)
    act(() => {
      vi.advanceTimersByTime(BOOK_PREVIEW_CONFIG.hoverOpenDelayMs)
    })
    await flushPromises()

    expect(screen.getByRole('dialog', { name: /Preview of Alpha Tome/i })).toBeInTheDocument()
    expect(screen.getByText('First preview page content.')).toBeInTheDocument()
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(fetch).toHaveBeenCalledWith(
      './previews/book-alpha.json',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    )
  })

  it('auto-plays every 4 seconds and stops at the last page without looping', async () => {
    render(<ShelfHarness />)
    const trigger = screen.getByTestId('book-book-alpha')

    fireEvent.pointerEnter(trigger)
    act(() => {
      vi.advanceTimersByTime(BOOK_PREVIEW_CONFIG.hoverOpenDelayMs)
    })
    await flushPromises()

    expect(screen.getByText('1 / 3')).toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(BOOK_PREVIEW_CONFIG.pageIntervalMs)
    })
    expect(screen.getByText('Second preview page content.')).toBeInTheDocument()
    expect(screen.getByText('2 / 3')).toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(BOOK_PREVIEW_CONFIG.pageIntervalMs)
    })
    expect(screen.getByText('Third and final preview page.')).toBeInTheDocument()
    expect(screen.getByText('3 / 3')).toBeInTheDocument()

    // Advancing again must NOT loop back to page 1.
    act(() => {
      vi.advanceTimersByTime(BOOK_PREVIEW_CONFIG.pageIntervalMs * 2)
    })
    expect(screen.getByText('3 / 3')).toBeInTheDocument()
    expect(screen.getByText('Third and final preview page.')).toBeInTheDocument()
  })

  it('keeps open and pauses auto-play when pointer moves onto the preview', async () => {
    render(<ShelfHarness />)
    const trigger = screen.getByTestId('book-book-alpha')

    fireEvent.pointerEnter(trigger)
    act(() => {
      vi.advanceTimersByTime(BOOK_PREVIEW_CONFIG.hoverOpenDelayMs)
    })
    await flushPromises()

    const dialog = screen.getByRole('dialog')
    fireEvent.pointerLeave(trigger)
    fireEvent.pointerEnter(dialog)

    act(() => {
      vi.advanceTimersByTime(BOOK_PREVIEW_CONFIG.pageIntervalMs * 2)
    })

    // Still open and still on page 1 because hovering preview pauses auto-play.
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getByText('1 / 3')).toBeInTheDocument()
  })

  it('closes 300 ms after leaving both book and preview', async () => {
    render(<ShelfHarness />)
    const trigger = screen.getByTestId('book-book-alpha')

    fireEvent.pointerEnter(trigger)
    act(() => {
      vi.advanceTimersByTime(BOOK_PREVIEW_CONFIG.hoverOpenDelayMs)
    })
    await flushPromises()

    fireEvent.pointerLeave(trigger)
    act(() => {
      vi.advanceTimersByTime(BOOK_PREVIEW_CONFIG.closeDelayMs - 50)
    })
    expect(screen.getByRole('dialog')).toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(60)
    })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('stays open when leaving trigger is ignored after opening in Reading Desk mode, and closes on leaving preview', async () => {
    render(<ShelfHarness />)
    const trigger = screen.getByTestId('book-book-alpha')

    fireEvent.pointerEnter(trigger)
    act(() => {
      vi.advanceTimersByTime(BOOK_PREVIEW_CONFIG.hoverOpenDelayMs)
    })
    await flushPromises()

    const dialog = screen.getByRole('dialog')
    expect(dialog).toBeInTheDocument()

    // Moving onto the Reading Desk pauses auto-play; leaving it closes after 300 ms.
    fireEvent.pointerEnter(dialog)
    fireEvent.pointerLeave(dialog)
    act(() => {
      vi.advanceTimersByTime(BOOK_PREVIEW_CONFIG.closeDelayMs - 20)
    })
    expect(screen.getByRole('dialog')).toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(30)
    })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('supports keyboard open, arrows, Esc close, and restores focus', async () => {
    render(<ShelfHarness />)
    const trigger = screen.getByTestId('book-book-alpha')
    trigger.focus()

    fireEvent.keyDown(trigger, { key: 'Enter' })
    await flushPromises()

    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getByText('1 / 3')).toBeInTheDocument()

    // User arrow press turns page and announces it via aria-live.
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(screen.getByText('2 / 3')).toBeInTheDocument()
    expect(screen.getByText('Page 2 of 3')).toBeInTheDocument()

    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(document.activeElement).toBe(trigger)
  })

  it('disables auto-play when prefers-reduced-motion is enabled', async () => {
    mockMatchMedia(true)
    render(<ShelfHarness />)
    const trigger = screen.getByTestId('book-book-alpha')

    fireEvent.keyDown(trigger, { key: 'Enter' })
    await flushPromises()

    expect(screen.getByText('1 / 3')).toBeInTheDocument()
    act(() => {
      vi.advanceTimersByTime(BOOK_PREVIEW_CONFIG.pageIntervalMs * 2)
    })
    expect(screen.getByText('1 / 3')).toBeInTheDocument()
  })

  it('shows "No preview available" on 404 response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 404,
      }),
    )

    render(<ShelfHarness />)
    fireEvent.keyDown(screen.getByTestId('book-book-alpha'), { key: 'Enter' })
    await flushPromises()

    expect(screen.getByText('No preview available')).toBeInTheDocument()
  })

  it('shows error state with retry when fetch fails', async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error('Network down'))
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => SAMPLE_PREVIEW_PAYLOAD,
      })
    vi.stubGlobal('fetch', fetchMock)

    render(<ShelfHarness />)
    fireEvent.keyDown(screen.getByTestId('book-book-alpha'), { key: 'Enter' })
    await flushPromises()

    expect(screen.getByText('Unable to load preview')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await flushPromises()

    expect(screen.getByText('First preview page content.')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('respects feature flag enabled: false', () => {
    render(<ShelfHarness config={{ enabled: false }} />)
    const trigger = screen.getByTestId('book-book-alpha')

    fireEvent.pointerEnter(trigger)
    act(() => {
      vi.advanceTimersByTime(BOOK_PREVIEW_CONFIG.hoverOpenDelayMs + 500)
    })

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('aborts an in-flight preview fetch when closed before completion', () => {
    let capturedSignal: AbortSignal | undefined
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((_url: string, init?: { signal?: AbortSignal }) => {
        capturedSignal = init?.signal
        return new Promise(() => {
          // Never resolves during this test
        })
      }),
    )

    render(<ShelfHarness />)
    const trigger = screen.getByTestId('book-book-alpha')

    fireEvent.keyDown(trigger, { key: 'Enter' })
    expect(capturedSignal).toBeDefined()
    expect(capturedSignal?.aborted).toBe(false)

    fireEvent.keyDown(window, { key: 'Escape' })
    expect(capturedSignal?.aborted).toBe(true)
  })
})
