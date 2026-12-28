import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

interface FloatingPopoverProps {
  open: boolean
  anchorEl: HTMLElement | null
  onClose: () => void
  width?: number
  align?: 'left' | 'right'
  offset?: number
  children: React.ReactNode
}

const VIEWPORT_PADDING = 12

export function FloatingPopover({
  open,
  anchorEl,
  onClose,
  width = 280,
  align = 'left',
  offset = 6,
  children
}: FloatingPopoverProps): React.JSX.Element | null {
  const popoverRef = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ top: number; left: number; ready: boolean }>({
    top: -9999,
    left: -9999,
    ready: false
  })

  useLayoutEffect(() => {
    if (!open || !anchorEl) return

    const updatePosition = (): void => {
      const rect = anchorEl.getBoundingClientRect()
      const pop = popoverRef.current
      const popWidth = pop ? pop.offsetWidth || width : width
      const popHeight = pop ? pop.offsetHeight || 320 : 320

      let left = align === 'right' ? rect.right - popWidth : rect.left
      if (left + popWidth > window.innerWidth - VIEWPORT_PADDING) {
        left = window.innerWidth - VIEWPORT_PADDING - popWidth
      }
      if (left < VIEWPORT_PADDING) {
        left = VIEWPORT_PADDING
      }

      const spaceBelow = window.innerHeight - rect.bottom - VIEWPORT_PADDING
      const spaceAbove = rect.top - VIEWPORT_PADDING

      let top: number
      if (spaceBelow >= popHeight + offset || spaceBelow >= spaceAbove) {
        top = rect.bottom + offset
        if (top + popHeight > window.innerHeight - VIEWPORT_PADDING) {
          top = Math.max(VIEWPORT_PADDING, window.innerHeight - VIEWPORT_PADDING - popHeight)
        }
      } else {
        top = Math.max(VIEWPORT_PADDING, rect.top - popHeight - offset)
      }

      setPos({ top, left, ready: true })
    }

    updatePosition()
    // Re-measure once after children paint (handles dynamic content height)
    const raf = requestAnimationFrame(updatePosition)
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
    }
  }, [open, anchorEl, width, align, offset])

  useEffect(() => {
    if (!open) return

    const onPointerDown = (e: PointerEvent): void => {
      const target = e.target as Node
      if (popoverRef.current?.contains(target)) return
      if (anchorEl?.contains(target)) return
      onClose()
    }

    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        onClose()
      }
    }

    window.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('keydown', onKeyDown, true)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('keydown', onKeyDown, true)
    }
  }, [open, anchorEl, onClose])

  if (!open || !anchorEl) return null

  return createPortal(
    <div
      ref={popoverRef}
      data-floating-popover="true"
      onClick={(e) => e.stopPropagation()}
      className="fixed z-[70] rounded-2xl overflow-hidden animate-modal-in"
      style={{
        top: pos.top,
        left: pos.left,
        width,
        maxWidth: `calc(100vw - ${VIEWPORT_PADDING * 2}px)`,
        maxHeight: `calc(100vh - ${VIEWPORT_PADDING * 2}px)`,
        opacity: pos.ready ? 1 : 0,
        backgroundColor: 'var(--bg-popover)',
        border: '1px solid var(--border-strong)',
        boxShadow: 'var(--shadow-modal)'
      }}
    >
      {children}
    </div>,
    document.body
  )
}
