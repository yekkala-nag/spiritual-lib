import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import {
  BOOK_PREVIEW_CONFIG,
  type BookPreviewConfig,
} from '@/lib/book-preview-config'
import type { Book } from '@/types/library'

export type UseBookPreviewReturn = {
  config: BookPreviewConfig
  activeBook: Book | null
  anchorRect: DOMRect | null
  triggerElement: HTMLElement | null
  isHoveringPreview: boolean
  openBook: (book: Book, element: HTMLElement) => void
  closePreview: (options?: { restoreFocus?: boolean }) => void
  scheduleOpen: (book: Book, element: HTMLElement) => void
  scheduleClose: () => void
  cancelTimers: () => void
  handlePreviewPointerEnter: () => void
  handlePreviewPointerLeave: () => void
}

export function useBookPreview(
  configOverride?: Partial<BookPreviewConfig>,
): UseBookPreviewReturn {
  const config = useMemo<BookPreviewConfig>(
    () => ({ ...BOOK_PREVIEW_CONFIG, ...configOverride }),
    [configOverride],
  )

  const [activeBook, setActiveBook] = useState<Book | null>(null)
  const [anchorRect, setAnchorRect] = useState<DOMRect | null>(null)
  const [triggerElement, setTriggerElement] = useState<HTMLElement | null>(null)
  const [isHoveringPreview, setIsHoveringPreview] = useState(false)

  const openTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const triggerRef = useRef<HTMLElement | null>(null)
  const activeBookIdRef = useRef<string | null>(null)
  const hoveringPreviewRef = useRef(false)
  const hoveringTriggerRef = useRef(false)
  const dismissedBookIdRef = useRef<string | null>(null)

  const clearOpenTimer = useCallback(() => {
    if (openTimerRef.current !== null) {
      clearTimeout(openTimerRef.current)
      openTimerRef.current = null
    }
  }, [])

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current !== null) {
      clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
  }, [])

  const cancelTimers = useCallback(() => {
    clearOpenTimer()
    clearCloseTimer()
  }, [clearCloseTimer, clearOpenTimer])

  const openBook = useCallback(
    (book: Book, element: HTMLElement) => {
      if (!config.enabled) return
      clearOpenTimer()
      clearCloseTimer()
      triggerRef.current = element
      activeBookIdRef.current = book.id
      hoveringTriggerRef.current = false
      setTriggerElement(element)
      setAnchorRect(element.getBoundingClientRect())
      setActiveBook(book)
    },
    [clearCloseTimer, clearOpenTimer, config.enabled],
  )

  const closePreview = useCallback(
    (options?: { restoreFocus?: boolean }) => {
      cancelTimers()
      const elementToFocus = triggerRef.current
      if (options?.restoreFocus && activeBookIdRef.current) {
        dismissedBookIdRef.current = activeBookIdRef.current
      }
      activeBookIdRef.current = null
      hoveringPreviewRef.current = false
      hoveringTriggerRef.current = false
      setIsHoveringPreview(false)
      setActiveBook(null)
      setAnchorRect(null)
      setTriggerElement(null)

      if (options?.restoreFocus && elementToFocus && elementToFocus.isConnected) {
        elementToFocus.focus()
      }
    },
    [cancelTimers],
  )

  const scheduleClose = useCallback(() => {
    hoveringTriggerRef.current = false
    dismissedBookIdRef.current = null
    clearOpenTimer()
    if (!activeBookIdRef.current) return
    clearCloseTimer()
    closeTimerRef.current = setTimeout(() => {
      closeTimerRef.current = null
      if (!hoveringPreviewRef.current && !hoveringTriggerRef.current) {
        closePreview()
      }
    }, config.closeDelayMs)
  }, [clearCloseTimer, clearOpenTimer, closePreview, config.closeDelayMs])

  const scheduleOpen = useCallback(
    (book: Book, element: HTMLElement) => {
      if (!config.enabled) return
      if (dismissedBookIdRef.current === book.id) return
      hoveringTriggerRef.current = true
      clearCloseTimer()
      clearOpenTimer()

      // Already open for this book — just keep it open and refresh position.
      if (activeBookIdRef.current === book.id) {
        setAnchorRect(element.getBoundingClientRect())
        return
      }

      openTimerRef.current = setTimeout(() => {
        openTimerRef.current = null
        openBook(book, element)
      }, config.hoverOpenDelayMs)
    },
    [clearCloseTimer, clearOpenTimer, config.enabled, config.hoverOpenDelayMs, openBook],
  )

  const handlePreviewPointerEnter = useCallback(() => {
    hoveringPreviewRef.current = true
    setIsHoveringPreview(true)
    clearCloseTimer()
  }, [clearCloseTimer])

  const handlePreviewPointerLeave = useCallback(() => {
    hoveringPreviewRef.current = false
    setIsHoveringPreview(false)
    clearCloseTimer()
    closeTimerRef.current = setTimeout(() => {
      closeTimerRef.current = null
      if (!hoveringPreviewRef.current && !hoveringTriggerRef.current) {
        closePreview()
      }
    }, config.closeDelayMs)
  }, [clearCloseTimer, closePreview, config.closeDelayMs])

  // Clear all timers on unmount.
  useEffect(() => cancelTimers, [cancelTimers])

  // Close immediately if feature flag is turned off.
  useEffect(() => {
    if (!config.enabled && activeBookIdRef.current) {
      closePreview()
    }
  }, [closePreview, config.enabled])

  // Keep anchor position in sync during scroll/resize while preview is open.
  useEffect(() => {
    if (!activeBook || !triggerElement) return

    const updateRect = () => {
      if (!triggerElement.isConnected) {
        closePreview()
        return
      }
      setAnchorRect(triggerElement.getBoundingClientRect())
    }

    window.addEventListener('resize', updateRect, { passive: true })
    window.addEventListener('scroll', updateRect, { passive: true })
    return () => {
      window.removeEventListener('resize', updateRect)
      window.removeEventListener('scroll', updateRect)
    }
  }, [activeBook, closePreview, triggerElement])

  return {
    config,
    activeBook,
    anchorRect,
    triggerElement,
    isHoveringPreview,
    openBook,
    closePreview,
    scheduleOpen,
    scheduleClose,
    cancelTimers,
    handlePreviewPointerEnter,
    handlePreviewPointerLeave,
  }
}
