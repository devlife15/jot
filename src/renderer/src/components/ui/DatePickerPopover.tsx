import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Armchair,
  ArrowRightCircle,
  Ban,
  Calendar,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Circle,
  Sun,
  X
} from 'lucide-react'
import { FloatingPopover } from './Popover'
import {
  addDaysToKey,
  diffDaysBetweenKeys,
  formatDateKey,
  formatDateSpan,
  getTodayKey,
  parseDateKey
} from '@renderer/utils/dateUtils'

interface DatePickerPopoverProps {
  open: boolean
  anchorEl: HTMLElement | null
  onClose: () => void
  value: string | null
  endDate?: string | null
  allowRange?: boolean
  align?: 'left' | 'right'
  onChange: (dateKey: string | null, endDateKey?: string | null) => void
}

const WEEKDAY_HEADERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec'
]
const MONTH_LOOKUP: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11
}
const WEEKDAY_LOOKUP: Record<string, number> = {
  sun: 0,
  sunday: 0,
  mon: 1,
  monday: 1,
  tue: 2,
  tues: 2,
  tuesday: 2,
  wed: 3,
  wednesday: 3,
  thu: 4,
  thur: 4,
  thurs: 4,
  thursday: 4,
  fri: 5,
  friday: 5,
  sat: 6,
  saturday: 6
}

function getNextWeekdayKey(todayKey: string, targetDow: number, forceNextWeek = false): string {
  const today = parseDateKey(todayKey)
  const currentDow = today.getDay()
  let delta = (targetDow - currentDow + 7) % 7
  if (delta === 0 || forceNextWeek) {
    delta = delta === 0 ? 7 : delta + (forceNextWeek && delta < 7 ? 7 : 0)
  }
  return addDaysToKey(todayKey, delta)
}

function getThisWeekendKey(todayKey: string): string {
  const today = parseDateKey(todayKey)
  const dow = today.getDay()
  if (dow === 6) return addDaysToKey(todayKey, 1) // Sat -> Sun
  if (dow === 0) return addDaysToKey(todayKey, 6) // Sun -> next Sat
  return addDaysToKey(todayKey, 6 - dow) // Mon-Fri -> upcoming Sat
}

function getNextMondayKey(todayKey: string): string {
  const today = parseDateKey(todayKey)
  const dow = today.getDay()
  const delta = dow === 0 ? 1 : 8 - dow
  return addDaysToKey(todayKey, delta)
}

function formatShortHint(dateKey: string, todayKey: string): string {
  const d = parseDateKey(dateKey)
  const today = parseDateKey(todayKey)
  const diff = diffDaysBetweenKeys(todayKey, dateKey)
  if (diff >= 0 && diff <= 6) {
    return WEEKDAY_NAMES[d.getDay()]
  }
  const base = `${WEEKDAY_NAMES[d.getDay()]} ${d.getDate()} ${MONTH_NAMES[d.getMonth()]}`
  return d.getFullYear() !== today.getFullYear() ? `${base} ${d.getFullYear()}` : base
}

function parseSingleNaturalDate(raw: string, todayKey: string): string | null {
  const s = raw.trim().toLowerCase()
  if (!s) return null

  if (s === 'today' || s === 'tod') return todayKey
  if (s === 'tomorrow' || s === 'tom' || s === 'tmr') return addDaysToKey(todayKey, 1)
  if (s === 'yesterday') return addDaysToKey(todayKey, -1)
  if (s === 'weekend' || s === 'this weekend') return getThisWeekendKey(todayKey)
  if (s === 'next week' || s === 'next wk') return getNextMondayKey(todayKey)

  // ISO YYYY-MM-DD
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if (iso) {
    const y = Number(iso[1])
    const m = Number(iso[2]) - 1
    const d = Number(iso[3])
    const dt = new Date(y, m, d)
    if (dt.getFullYear() === y && dt.getMonth() === m && dt.getDate() === d) {
      return formatDateKey(dt)
    }
    return null
  }

  // "in N days" / "+Nd" / "+Nw"
  const rel = s.match(/^(?:in\s+|\+)(\d+)\s*(d|day|days|w|wk|week|weeks)$/)
  if (rel) {
    const n = Number(rel[1])
    const mult = rel[2].startsWith('w') ? 7 : 1
    return addDaysToKey(todayKey, n * mult)
  }

  // "next mon" / "mon"
  const nextWd = s.match(/^(next\s+)?([a-z]+)$/)
  if (nextWd && WEEKDAY_LOOKUP[nextWd[2]] !== undefined) {
    const targetDow = WEEKDAY_LOOKUP[nextWd[2]]
    const today = parseDateKey(todayKey)
    if (nextWd[1]) {
      return getNextWeekdayKey(todayKey, targetDow, true)
    }
    const delta = (targetDow - today.getDay() + 7) % 7
    return addDaysToKey(todayKey, delta === 0 ? 7 : delta)
  }

  // "jan 15" or "jan 15 2027"
  const monDay = s.match(/^([a-z]+)\s+(\d{1,2})(?:[,\s]+(\d{4}))?$/)
  if (monDay && MONTH_LOOKUP[monDay[1]] !== undefined) {
    const m = MONTH_LOOKUP[monDay[1]]
    const d = Number(monDay[2])
    const today = parseDateKey(todayKey)
    let y = monDay[3] ? Number(monDay[3]) : today.getFullYear()
    let dt = new Date(y, m, d)
    if (!monDay[3] && dt < today) {
      y += 1
      dt = new Date(y, m, d)
    }
    if (dt.getMonth() === m && dt.getDate() === d) return formatDateKey(dt)
    return null
  }

  // "15 jan" or "15 jan 2027"
  const dayMon = s.match(/^(\d{1,2})\s+([a-z]+)(?:[,\s]+(\d{4}))?$/)
  if (dayMon && MONTH_LOOKUP[dayMon[2]] !== undefined) {
    const d = Number(dayMon[1])
    const m = MONTH_LOOKUP[dayMon[2]]
    const today = parseDateKey(todayKey)
    let y = dayMon[3] ? Number(dayMon[3]) : today.getFullYear()
    let dt = new Date(y, m, d)
    if (!dayMon[3] && dt < today) {
      y += 1
      dt = new Date(y, m, d)
    }
    if (dt.getMonth() === m && dt.getDate() === d) return formatDateKey(dt)
    return null
  }

  return null
}

function parseNaturalDateInput(
  raw: string,
  todayKey: string,
  allowRange: boolean
): { start: string; end: string | null } | null {
  const trimmed = raw.trim()
  if (!trimmed) return null

  if (allowRange) {
    // Support "dec 29 - 31", "dec 29 to jan 2", "2026-12-29 - 2026-12-31"
    const rangeMatch = trimmed.match(/^(.+?)\s*(?:-|–|to)\s*(.+)$/i)
    if (rangeMatch && !/^\d{4}-\d{1,2}-\d{1,2}$/.test(trimmed)) {
      const leftStr = rangeMatch[1].trim()
      const rightStr = rangeMatch[2].trim()
      const start = parseSingleNaturalDate(leftStr, todayKey)
      if (start) {
        // Right side might be just a day number like "31" (e.g. "dec 29 - 31")
        if (/^\d{1,2}$/.test(rightStr)) {
          const startDate = parseDateKey(start)
          const endDay = Number(rightStr)
          const endDate = new Date(startDate.getFullYear(), startDate.getMonth(), endDay)
          if (endDate.getDate() === endDay) {
            const endKey = formatDateKey(endDate)
            if (endKey > start) return { start, end: endKey }
          }
        }
        const end = parseSingleNaturalDate(rightStr, todayKey)
        if (end && end > start) return { start, end }
      }
    }
  }

  const single = parseSingleNaturalDate(trimmed, todayKey)
  if (single) return { start: single, end: null }
  return null
}

interface MonthCell {
  dateKey: string
  day: number
  inMonth: boolean
}

function buildMonthCells(year: number, month: number): MonthCell[] {
  const firstOfMonth = new Date(year, month, 1)
  // Monday-first offset: Mon=0 ... Sun=6
  const startOffset = (firstOfMonth.getDay() + 6) % 7
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const totalSlots = Math.ceil((startOffset + daysInMonth) / 7) * 7
  const cells: MonthCell[] = []

  for (let i = 0; i < totalSlots; i++) {
    const dt = new Date(year, month, 1 - startOffset + i)
    cells.push({
      dateKey: formatDateKey(dt),
      day: dt.getDate(),
      inMonth: dt.getMonth() === month
    })
  }
  return cells
}

export function DatePickerPopover(props: DatePickerPopoverProps): React.JSX.Element | null {
  if (!props.open || !props.anchorEl) return null
  return <DatePickerPopoverContent {...props} />
}

function DatePickerPopoverContent({
  open,
  anchorEl,
  onClose,
  value,
  endDate = null,
  allowRange = false,
  align = 'left',
  onChange
}: DatePickerPopoverProps): React.JSX.Element {
  const todayKey = getTodayKey()
  const initialDate = parseDateKey(value ?? todayKey)

  const [viewYear, setViewYear] = useState(initialDate.getFullYear())
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth())
  const [query, setQuery] = useState('')
  const [rangeMode, setRangeMode] = useState(Boolean(allowRange && endDate))
  const [hoveredKey, setHoveredKey] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const raf = requestAnimationFrame(() => inputRef.current?.focus())
    return () => cancelAnimationFrame(raf)
  }, [])

  const parsedQuery = useMemo(
    () => parseNaturalDateInput(query, todayKey, allowRange),
    [query, todayKey, allowRange]
  )

  const cells = useMemo(() => buildMonthCells(viewYear, viewMonth), [viewYear, viewMonth])

  const tomorrowKey = addDaysToKey(todayKey, 1)
  const weekendKey = getThisWeekendKey(todayKey)
  const nextWeekKey = getNextMondayKey(todayKey)

  const effectiveStart = value
  const effectiveEnd =
    allowRange && rangeMode && value
      ? endDate || (hoveredKey && hoveredKey > value ? hoveredKey : null)
      : allowRange && endDate
        ? endDate
        : null

  const currentSpanDays =
    allowRange && value && endDate && endDate > value ? diffDaysBetweenKeys(value, endDate) + 1 : 1

  const stepMonth = (delta: number): void => {
    const dt = new Date(viewYear, viewMonth + delta, 1)
    setViewYear(dt.getFullYear())
    setViewMonth(dt.getMonth())
  }

  const jumpToCurrentMonth = (): void => {
    const now = parseDateKey(todayKey)
    setViewYear(now.getFullYear())
    setViewMonth(now.getMonth())
  }

  const handleQuickSelect = (dateKey: string | null): void => {
    if (!dateKey) {
      onChange(null, null)
      onClose()
      return
    }
    if (allowRange && value && endDate && endDate > value) {
      const span = diffDaysBetweenKeys(value, endDate)
      onChange(dateKey, addDaysToKey(dateKey, span))
    } else {
      onChange(dateKey, null)
    }
    onClose()
  }

  const handleCellClick = (dateKey: string): void => {
    if (allowRange && rangeMode) {
      if (!value || (endDate && dateKey <= value) || dateKey <= value) {
        // Start a new range from this date
        onChange(dateKey, null)
        return
      }
      onChange(value, dateKey)
      onClose()
      return
    }

    onChange(dateKey, null)
    onClose()
  }

  const handleSpanPreset = (totalDays: number): void => {
    const startKey = value ?? todayKey
    if (totalDays <= 1) {
      setRangeMode(false)
      onChange(startKey, null)
      return
    }
    setRangeMode(true)
    onChange(startKey, addDaysToKey(startKey, totalDays - 1))
    onClose()
  }

  const handleQuerySubmit = (e: React.FormEvent): void => {
    e.preventDefault()
    if (!parsedQuery) return
    onChange(parsedQuery.start, parsedQuery.end)
    onClose()
  }

  return (
    <FloatingPopover open={open} anchorEl={anchorEl} onClose={onClose} width={284} align={align}>
      <div className="flex flex-col select-none">
        {/* Top Smart Date Input */}
        <form
          onSubmit={handleQuerySubmit}
          className="flex items-center gap-2 px-3 py-2.5"
          style={{ borderBottom: '1px solid var(--border-subtle)' }}
        >
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={allowRange ? 'Type a date (e.g. dec 29 - 31)' : 'Type a date...'}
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
              {parsedQuery.end
                ? formatDateSpan(parsedQuery.start, parsedQuery.end)
                : formatShortHint(parsedQuery.start, todayKey)}
            </button>
          )}
        </form>

        {/* Quick Shortcuts */}
        <div className="py-1.5 px-1.5" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
          <button
            type="button"
            onClick={() => handleQuickSelect(todayKey)}
            className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[12.5px] font-medium cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
            style={{ color: 'var(--text-primary)' }}
          >
            <span className="flex items-center gap-2.5">
              <Calendar size={14} style={{ color: '#10b981' }} />
              Today
            </span>
            <span className="text-[11.5px] font-normal" style={{ color: 'var(--text-muted)' }}>
              {formatShortHint(todayKey, todayKey)}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleQuickSelect(tomorrowKey)}
            className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[12.5px] font-medium cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
            style={{ color: 'var(--text-primary)' }}
          >
            <span className="flex items-center gap-2.5">
              <Sun size={14} style={{ color: '#f59e0b' }} />
              Tomorrow
            </span>
            <span className="text-[11.5px] font-normal" style={{ color: 'var(--text-muted)' }}>
              {formatShortHint(tomorrowKey, todayKey)}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleQuickSelect(weekendKey)}
            className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[12.5px] font-medium cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
            style={{ color: 'var(--text-primary)' }}
          >
            <span className="flex items-center gap-2.5">
              <Armchair size={14} style={{ color: '#0ea5e9' }} />
              This weekend
            </span>
            <span className="text-[11.5px] font-normal" style={{ color: 'var(--text-muted)' }}>
              {formatShortHint(weekendKey, todayKey)}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleQuickSelect(nextWeekKey)}
            className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[12.5px] font-medium cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
            style={{ color: 'var(--text-primary)' }}
          >
            <span className="flex items-center gap-2.5">
              <ArrowRightCircle size={14} style={{ color: '#8b5cf6' }} />
              Next week
            </span>
            <span className="text-[11.5px] font-normal" style={{ color: 'var(--text-muted)' }}>
              {formatShortHint(nextWeekKey, todayKey)}
            </span>
          </button>

          {value && (
            <button
              type="button"
              onClick={() => handleQuickSelect(null)}
              className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[12.5px] font-medium cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
              style={{ color: 'var(--text-secondary)' }}
            >
              <Ban size={14} style={{ color: 'var(--text-muted)' }} />
              No date
            </button>
          )}
        </div>

        {/* Mini Month Calendar */}
        <div className="px-3 pt-2.5 pb-2.5">
          <div className="flex items-center justify-between mb-2">
            <span
              className="text-[12.5px] font-bold tracking-[-0.01em]"
              style={{ color: 'var(--text-primary)' }}
            >
              {MONTH_NAMES[viewMonth]} {viewYear}
            </span>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => stepMonth(-1)}
                title="Previous month"
                className="w-6 h-6 rounded-md flex items-center justify-center cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
                style={{ color: 'var(--text-secondary)' }}
              >
                <ChevronLeft size={14} />
              </button>
              <button
                type="button"
                onClick={jumpToCurrentMonth}
                title="Jump to current month"
                className="w-6 h-6 rounded-md flex items-center justify-center cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
                style={{ color: 'var(--text-muted)' }}
              >
                <Circle size={8} />
              </button>
              <button
                type="button"
                onClick={() => stepMonth(1)}
                title="Next month"
                className="w-6 h-6 rounded-md flex items-center justify-center cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
                style={{ color: 'var(--text-secondary)' }}
              >
                <ChevronRight size={14} />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 mb-1">
            {WEEKDAY_HEADERS.map((letter, idx) => (
              <div
                key={idx}
                className="h-6 flex items-center justify-center text-[10.5px] font-semibold"
                style={{ color: 'var(--text-muted)' }}
              >
                {letter}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-y-0.5" onMouseLeave={() => setHoveredKey(null)}>
            {cells.map((cell) => {
              const isToday = cell.dateKey === todayKey
              const isStart = effectiveStart === cell.dateKey
              const isEnd = Boolean(effectiveEnd && effectiveEnd === cell.dateKey)
              const isInRange = Boolean(
                effectiveStart &&
                effectiveEnd &&
                cell.dateKey > effectiveStart &&
                cell.dateKey < effectiveEnd
              )
              const hasRange = Boolean(
                effectiveStart && effectiveEnd && effectiveEnd > effectiveStart
              )
              const isEndpoint = isStart || isEnd

              return (
                <div
                  key={cell.dateKey}
                  className="relative h-8 flex items-center justify-center"
                  onMouseEnter={() => {
                    if (allowRange && rangeMode && value && !endDate) {
                      setHoveredKey(cell.dateKey)
                    }
                  }}
                >
                  {/* Continuous range strip behind day circle */}
                  {hasRange && (isInRange || isStart || isEnd) && (
                    <div
                      className="absolute inset-y-1 pointer-events-none"
                      style={{
                        left: isStart ? '50%' : 0,
                        right: isEnd ? '50%' : 0,
                        backgroundColor: 'var(--accent-coral-soft)'
                      }}
                    />
                  )}

                  <button
                    type="button"
                    onClick={() => handleCellClick(cell.dateKey)}
                    className={`relative z-10 w-7 h-7 rounded-full flex items-center justify-center text-[12px] tabular-nums cursor-pointer transition-colors ${
                      isEndpoint ? 'font-bold' : isToday ? 'font-bold' : 'font-medium'
                    } ${!isEndpoint ? 'hover:bg-[var(--bg-active)]' : ''}`}
                    style={{
                      backgroundColor: isEndpoint ? 'var(--accent-coral)' : 'transparent',
                      color: isEndpoint
                        ? 'var(--accent-coral-fg)'
                        : isInRange
                          ? 'var(--accent-coral)'
                          : isToday
                            ? 'var(--accent-coral)'
                            : cell.inMonth
                              ? 'var(--text-primary)'
                              : 'var(--text-muted)',
                      opacity: cell.inMonth || isEndpoint || isInRange ? 1 : 0.45,
                      boxShadow:
                        isToday && !isEndpoint ? 'inset 0 0 0 1.5px var(--accent-coral)' : 'none'
                    }}
                  >
                    {cell.day}
                  </button>
                </div>
              )
            })}
          </div>
        </div>

        {/* Multi-day Footer (Task Detail only) */}
        {allowRange && (
          <div
            className="px-3 py-2.5 space-y-2"
            style={{ borderTop: '1px solid var(--border-subtle)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  if (rangeMode) {
                    setRangeMode(false)
                    if (endDate && value) onChange(value, null)
                  } else {
                    setRangeMode(true)
                    if (!value) onChange(todayKey, null)
                  }
                }}
                className="flex-1 flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[12px] font-medium cursor-pointer transition-colors"
                style={{
                  backgroundColor: rangeMode ? 'var(--accent-coral-soft)' : 'var(--bg-hover)',
                  color: rangeMode ? 'var(--accent-coral)' : 'var(--text-secondary)'
                }}
              >
                <span className="flex items-center gap-1.5">
                  <CalendarRange size={13} />
                  {value && endDate
                    ? `${formatDateSpan(value, endDate)} (${currentSpanDays}d)`
                    : rangeMode
                      ? 'Pick end date above'
                      : 'Multi-day range'}
                </span>
                {rangeMode && <X size={12} />}
              </button>
            </div>

            <div className="grid grid-cols-5 gap-1">
              {[
                { days: 1, label: '1d' },
                { days: 2, label: '2d' },
                { days: 3, label: '3d' },
                { days: 5, label: '5d' },
                { days: 7, label: '1w' }
              ].map((preset) => {
                const active = Boolean(value) && currentSpanDays === preset.days
                return (
                  <button
                    key={preset.days}
                    type="button"
                    onClick={() => handleSpanPreset(preset.days)}
                    className="py-1 rounded-md text-[11px] font-semibold tabular-nums cursor-pointer transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--accent-coral-soft)' : 'var(--bg-hover)',
                      color: active ? 'var(--accent-coral)' : 'var(--text-secondary)'
                    }}
                  >
                    {preset.label}
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </FloatingPopover>
  )
}
