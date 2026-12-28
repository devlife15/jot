import { useEffect, useMemo, useRef, useState } from 'react'
import { CalendarOff, Check, Clock } from 'lucide-react'
import { FloatingPopover } from './Popover'
import { formatDuration } from '@renderer/utils/dateUtils'

interface TimePickerPopoverProps {
  open: boolean
  anchorEl: HTMLElement | null
  onClose: () => void
  /** 24-hour "HH:mm" string, or empty string if unset */
  value: string
  durationMin?: number | null
  showDuration?: boolean
  clearLabel?: string
  align?: 'left' | 'right'
  onChangeTime: (hhmm: string | null) => void
  onChangeDuration?: (minutes: number | null) => void
}

const DURATION_PRESETS = [15, 30, 45, 60, 90, 120]

interface TimeSlot {
  hhmm: string
  label: string
  minutes: number
}

function formatHHMMTo12h(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':')
  const h = Number(hStr)
  const m = Number(mStr)
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm
  const period = h >= 12 ? 'PM' : 'AM'
  const hour12 = h % 12 === 0 ? 12 : h % 12
  return `${hour12}:${String(m).padStart(2, '0')} ${period}`
}

function buildTimeSlots(): TimeSlot[] {
  const slots: TimeSlot[] = []
  for (let mins = 0; mins < 24 * 60; mins += 30) {
    const h = Math.floor(mins / 60)
    const m = mins % 60
    const hhmm = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
    slots.push({
      hhmm,
      label: formatHHMMTo12h(hhmm),
      minutes: mins
    })
  }
  return slots
}

const ALL_TIME_SLOTS = buildTimeSlots()

function parseNaturalTimeInput(raw: string): string | null {
  const s = raw.trim().toLowerCase().replace(/\s+/g, '')
  if (!s) return null

  // Match patterns like "9", "9p", "9pm", "9:30", "9:30pm", "930p", "14:15", "1430"
  const match = s.match(/^(\d{1,2})(?::?(\d{2}))?(a|am|p|pm)?$/)
  if (!match) return null

  let hours = Number(match[1])
  const minutes = match[2] ? Number(match[2]) : 0
  const meridian = match[3]

  if (Number.isNaN(hours) || Number.isNaN(minutes) || minutes < 0 || minutes > 59) return null

  if (meridian) {
    if (hours < 1 || hours > 12) return null
    const isPm = meridian.startsWith('p')
    if (isPm && hours < 12) hours += 12
    if (!isPm && hours === 12) hours = 0
  } else {
    if (hours < 0 || hours > 23) return null
  }

  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
}

export function TimePickerPopover(props: TimePickerPopoverProps): React.JSX.Element | null {
  if (!props.open || !props.anchorEl) return null
  return <TimePickerPopoverContent {...props} />
}

function TimePickerPopoverContent({
  open,
  anchorEl,
  onClose,
  value,
  durationMin = null,
  showDuration = false,
  clearLabel = 'Unschedule',
  align = 'left',
  onChangeTime,
  onChangeDuration
}: TimePickerPopoverProps): React.JSX.Element {
  const [query, setQuery] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  const parsedQuery = useMemo(() => parseNaturalTimeInput(query), [query])

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      inputRef.current?.focus()
      const container = listRef.current
      if (!container) return
      // Scroll selected slot (or 9:00 AM default) cleanly into view
      const targetHHMM = value || '09:00'
      const [h, m] = targetHHMM.split(':').map(Number)
      const snappedMins = Number.isNaN(h) ? 540 : Math.floor((h * 60 + (m || 0)) / 30) * 30
      const targetIndex = Math.max(0, Math.min(ALL_TIME_SLOTS.length - 1, snappedMins / 30))
      const rowHeight = 32
      container.scrollTop = Math.max(0, targetIndex * rowHeight - 64)
    })
    return () => cancelAnimationFrame(raf)
  }, [value])

  const handleSubmit = (e: React.FormEvent): void => {
    e.preventDefault()
    if (!parsedQuery) return
    onChangeTime(parsedQuery)
    onClose()
  }

  return (
    <FloatingPopover open={open} anchorEl={anchorEl} onClose={onClose} width={252} align={align}>
      <div className="flex flex-col select-none">
        {/* Top Smart Time Input */}
        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2 px-3 py-2.5"
          style={{ borderBottom: '1px solid var(--border-subtle)' }}
        >
          <Clock size={13.5} className="shrink-0" style={{ color: 'var(--text-muted)' }} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type time (e.g. 9:15 PM)"
            className="flex-1 min-w-0 bg-transparent text-[13px] font-medium outline-none placeholder:text-[var(--text-muted)]"
            style={{ color: 'var(--text-primary)' }}
          />
          {parsedQuery && (
            <button
              type="submit"
              className="px-1.5 py-0.5 rounded-md text-[11px] font-semibold tabular-nums shrink-0 cursor-pointer"
              style={{
                backgroundColor: 'var(--accent-coral-soft)',
                color: 'var(--accent-coral)'
              }}
            >
              {formatHHMMTo12h(parsedQuery)}
            </button>
          )}
        </form>

        {/* Scrollable 12-Hour Slot List */}
        <div ref={listRef} className="max-h-[208px] overflow-y-auto py-1.5 px-1.5">
          {ALL_TIME_SLOTS.map((slot) => {
            const active = value === slot.hhmm
            return (
              <button
                key={slot.hhmm}
                type="button"
                onClick={() => {
                  onChangeTime(slot.hhmm)
                  onClose()
                }}
                className="w-full h-8 flex items-center justify-between px-2.5 rounded-lg text-[12.5px] font-medium tabular-nums cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
                style={{
                  backgroundColor: active ? 'var(--accent-coral-soft)' : undefined,
                  color: active ? 'var(--accent-coral)' : 'var(--text-primary)'
                }}
              >
                <span>{slot.label}</span>
                {active && <Check size={13} />}
              </button>
            )
          })}
        </div>

        {/* Optional Duration Presets */}
        {showDuration && onChangeDuration && (
          <div
            className="px-3 py-2.5 space-y-2"
            style={{ borderTop: '1px solid var(--border-subtle)' }}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                Duration
              </span>
              {!value && durationMin !== null && (
                <button
                  type="button"
                  onClick={() => onChangeDuration(null)}
                  className="text-[11px] font-medium cursor-pointer hover:underline"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Clear
                </button>
              )}
            </div>
            <div className="grid grid-cols-3 gap-1">
              {DURATION_PRESETS.map((mins) => {
                const active = durationMin === mins
                return (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => onChangeDuration(mins)}
                    className="py-1.5 rounded-lg text-[11.5px] font-semibold tabular-nums cursor-pointer transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--accent-coral-soft)' : 'var(--bg-hover)',
                      color: active ? 'var(--accent-coral)' : 'var(--text-secondary)'
                    }}
                  >
                    {formatDuration(mins)}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {/* Clear / Unschedule Footer */}
        {value && (
          <div className="px-1.5 py-1.5" style={{ borderTop: '1px solid var(--border-subtle)' }}>
            <button
              type="button"
              onClick={() => {
                onChangeTime(null)
                onClose()
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[12px] font-medium cursor-pointer transition-colors hover:bg-[var(--danger-soft)]"
              style={{ color: 'var(--danger)' }}
            >
              <CalendarOff size={13} />
              {clearLabel}
            </button>
          </div>
        )}
      </div>
    </FloatingPopover>
  )
}
