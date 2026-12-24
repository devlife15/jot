import { useEffect, useRef, useState } from 'react'
import { playPencilCheck } from '@renderer/utils/sound'

interface TaskCheckboxProps {
  checked: boolean
  onToggle: () => void
  size?: 'sm' | 'md'
  className?: string
}

export function TaskCheckbox({
  checked,
  onToggle,
  size = 'md',
  className = ''
}: TaskCheckboxProps): React.JSX.Element {
  const [popping, setPopping] = useState(false)
  const dim = size === 'sm' ? 15 : 17

  const handleClick = (e: React.MouseEvent): void => {
    e.stopPropagation()
    if (!checked) {
      playPencilCheck()
      setPopping(true)
      setTimeout(() => setPopping(false), 240)
    }
    onToggle()
  }

  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      data-checked={checked ? 'true' : 'false'}
      onClick={handleClick}
      onPointerDown={(e) => e.stopPropagation()}
      className={`jot-checkbox shrink-0 rounded-[5px] flex items-center justify-center transition-colors duration-150 cursor-pointer ${
        popping ? 'animate-checkbox-pop' : ''
      } ${className}`}
      style={{
        width: dim,
        height: dim
      }}
    >
      <svg
        width={size === 'sm' ? 9 : 11}
        height={size === 'sm' ? 9 : 11}
        viewBox="0 0 12 12"
        fill="none"
        className="transition-opacity duration-150"
        style={{ opacity: checked ? 1 : 0 }}
      >
        <path
          d="M2.2 6.4L4.8 9L9.8 3.2"
          stroke="var(--accent-coral-fg)"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  )
}

interface LineBox {
  left: number
  top: number
  width: number
  height: number
}

const STRIKE_PATHS = [
  'M2 6.8 C 36 4.1, 74 8.2, 112 5.6 C 148 3.3, 176 7.4, 198 5.2',
  'M2 5.4 C 42 7.8, 86 4.2, 128 6.9 C 160 8.1, 182 4.8, 198 6.2'
]

function measureTextLines(wrapper: HTMLElement, textEl: HTMLElement): LineBox[] {
  const range = document.createRange()
  range.selectNodeContents(textEl)
  const rawRects = Array.from(range.getClientRects()).filter((r) => r.width > 0.5 && r.height > 0.5)
  if (rawRects.length === 0) return []

  const hostRect = wrapper.getBoundingClientRect()
  const merged: LineBox[] = []

  for (const r of rawRects) {
    const left = r.left - hostRect.left
    const top = r.top - hostRect.top
    const right = r.right - hostRect.left
    const bottom = r.bottom - hostRect.top

    const last = merged[merged.length - 1]
    if (last && Math.abs(top - last.top) < 4) {
      const minLeft = Math.min(last.left, left)
      const maxRight = Math.max(last.left + last.width, right)
      last.left = minLeft
      last.width = maxRight - minLeft
      last.height = Math.max(last.height, bottom - last.top)
    } else {
      merged.push({
        left,
        top,
        width: right - left,
        height: bottom - top
      })
    }
  }

  return merged
}

interface HandDrawnStrikeProps {
  text: string
  checked: boolean
  className?: string
  truncate?: boolean
}

export function HandDrawnStrike({
  text,
  checked,
  className = '',
  truncate = false
}: HandDrawnStrikeProps): React.JSX.Element {
  const wrapperRef = useRef<HTMLSpanElement>(null)
  const textRef = useRef<HTMLSpanElement>(null)
  const [lines, setLines] = useState<LineBox[]>([])

  useEffect(() => {
    if (truncate) return
    const wrapper = wrapperRef.current
    const textEl = textRef.current
    if (!wrapper || !textEl) return

    const update = (): void => {
      const next = measureTextLines(wrapper, textEl)
      setLines((prev) => {
        if (
          prev.length === next.length &&
          prev.every(
            (p, i) =>
              Math.abs(p.left - next[i].left) < 0.5 &&
              Math.abs(p.top - next[i].top) < 0.5 &&
              Math.abs(p.width - next[i].width) < 0.5 &&
              Math.abs(p.height - next[i].height) < 0.5
          )
        ) {
          return prev
        }
        return next
      })
    }

    const rafId = requestAnimationFrame(update)
    const observer = new ResizeObserver(update)
    observer.observe(wrapper)

    return () => {
      cancelAnimationFrame(rafId)
      observer.disconnect()
    }
  }, [text, truncate])

  return (
    <span
      ref={wrapperRef}
      className={`relative inline-block max-w-full transition-colors duration-200 ${
        truncate ? 'truncate' : ''
      } ${className}`}
      style={{
        color: checked ? 'var(--text-muted)' : 'var(--text-primary)'
      }}
    >
      <span ref={textRef} className={truncate ? 'block truncate' : 'break-words'}>
        {text}
      </span>

      {/* Single-line fast path for truncated calendar blocks */}
      {truncate || lines.length === 0 ? (
        <svg
          aria-hidden="true"
          viewBox="0 0 200 12"
          preserveAspectRatio="none"
          className="pointer-events-none absolute left-[-2px] right-[-2px] top-1/2 -translate-y-1/2 w-[calc(100%+4px)] h-[10px] overflow-visible"
        >
          <path
            d={STRIKE_PATHS[0]}
            fill="none"
            stroke="var(--accent-coral)"
            strokeWidth="1.9"
            strokeLinecap="round"
            className="jot-strike-path"
            data-checked={checked ? 'true' : 'false'}
          />
        </svg>
      ) : (
        /* Per-line organic hand-drawn strikethrough for wrapped multi-line task titles */
        lines.map((line, idx) => (
          <svg
            key={idx}
            aria-hidden="true"
            viewBox="0 0 200 12"
            preserveAspectRatio="none"
            className="pointer-events-none absolute overflow-visible"
            style={{
              left: `${line.left - 2}px`,
              top: `${line.top + line.height / 2 - 5}px`,
              width: `${line.width + 4}px`,
              height: '10px'
            }}
          >
            <path
              d={STRIKE_PATHS[idx % STRIKE_PATHS.length]}
              fill="none"
              stroke="var(--accent-coral)"
              strokeWidth="1.9"
              strokeLinecap="round"
              className="jot-strike-path"
              data-checked={checked ? 'true' : 'false'}
              style={{
                transitionDelay: checked ? `${idx * 75}ms` : '0ms'
              }}
            />
          </svg>
        ))
      )}
    </span>
  )
}
