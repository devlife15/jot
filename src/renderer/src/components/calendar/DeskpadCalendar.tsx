import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { CATEGORY_META, type Task, type TaskCategory } from '@shared/types'
import { useJotStore } from '@renderer/store/useJotStore'
import {
  addDaysToKey,
  diffDaysBetweenKeys,
  formatDateKey,
  formatTimeShort,
  getTodayKey,
  isMultiDayTask
} from '@renderer/utils/dateUtils'

type DeskpadScale = 'month' | 'year'
type CategoryFilter = 'all' | TaskCategory | 'gcal'
type StatusFilter = 'all' | 'todo' | 'done'

const WEEKDAYS_MON = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December'
]

const CATEGORY_FILTERS: Array<{ id: CategoryFilter; label: string; dot?: string }> = [
  { id: 'all', label: 'All' },
  { id: 'mint', label: CATEGORY_META.mint.shortLabel, dot: CATEGORY_META.mint.color },
  { id: 'lavender', label: CATEGORY_META.lavender.shortLabel, dot: CATEGORY_META.lavender.color },
  { id: 'sky', label: CATEGORY_META.sky.shortLabel, dot: CATEGORY_META.sky.color },
  { id: 'amber', label: CATEGORY_META.amber.shortLabel, dot: CATEGORY_META.amber.color },
  { id: 'rose', label: CATEGORY_META.rose.shortLabel, dot: CATEGORY_META.rose.color },
  { id: 'gcal', label: 'Google Calendar' }
]

const STATUS_FILTERS: Array<{ id: StatusFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'todo', label: 'Open' },
  { id: 'done', label: 'Done' }
]

function buildMonthCells(year: number, month: number): Array<number | null> {
  const firstDay = new Date(year, month, 1)
  // Monday = 0, Tuesday = 1, ..., Sunday = 6
  const mondayOffset = (firstDay.getDay() + 6) % 7
  const daysInMonth = new Date(year, month + 1, 0).getDate()

  const cells: Array<number | null> = Array.from({ length: mondayOffset }, () => null)
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push(d)
  }
  return cells
}

function makeDateKey(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

export function DeskpadCalendar(): React.JSX.Element {
  const tasks = useJotStore((s) => s.tasks)

  const todayKey = getTodayKey()
  const initialDate = useMemo(() => new Date(), [])

  const [scale, setScale] = useState<DeskpadScale>('month')
  const [viewYear, setViewYear] = useState<number>(initialDate.getFullYear())
  const [viewMonth, setViewMonth] = useState<number>(initialDate.getMonth())
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')

  // Group filtered tasks/events by YYYY-MM-DD
  const itemsByDate = useMemo(() => {
    const map = new Map<string, Task[]>()

    for (const task of tasks) {
      if (categoryFilter === 'gcal' && !task.is_external_gcal) continue
      if (
        categoryFilter !== 'all' &&
        categoryFilter !== 'gcal' &&
        (task.is_external_gcal || task.category !== categoryFilter)
      ) {
        continue
      }
      if (statusFilter !== 'all' && !task.is_external_gcal && task.status !== statusFilter) {
        continue
      }
      if (statusFilter === 'done' && task.is_external_gcal) {
        continue
      }

      if (isMultiDayTask(task) && task.due_date && task.end_date) {
        const span = Math.min(365, diffDaysBetweenKeys(task.due_date, task.end_date))
        for (let offset = 0; offset <= span; offset += 1) {
          const dayKey = addDaysToKey(task.due_date, offset)
          const list = map.get(dayKey) ?? []
          list.push(task)
          map.set(dayKey, list)
        }
        continue
      }

      const dateKey = task.scheduled_start
        ? formatDateKey(new Date(task.scheduled_start))
        : task.due_date
      if (!dateKey) continue

      const list = map.get(dateKey) ?? []
      list.push(task)
      map.set(dateKey, list)
    }

    for (const [, list] of map) {
      list.sort((a, b) => {
        if (a.scheduled_start && b.scheduled_start) {
          return a.scheduled_start.localeCompare(b.scheduled_start)
        }
        if (a.scheduled_start) return -1
        if (b.scheduled_start) return 1
        return a.created_at.localeCompare(b.created_at)
      })
    }

    return map
  }, [tasks, categoryFilter, statusFilter])

  const stepPeriod = (delta: -1 | 1): void => {
    if (scale === 'year') {
      setViewYear((y) => y + delta)
      return
    }
    const next = new Date(viewYear, viewMonth + delta, 1)
    setViewYear(next.getFullYear())
    setViewMonth(next.getMonth())
  }

  const jumpToCurrent = (): void => {
    const now = new Date()
    setViewYear(now.getFullYear())
    setViewMonth(now.getMonth())
  }

  // Summary counts for current visible period
  const periodStats = useMemo(() => {
    const prefix =
      scale === 'month' ? `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-` : `${viewYear}-`
    let totalItems = 0
    let activeDays = 0
    for (const [dateKey, list] of itemsByDate) {
      if (dateKey.startsWith(prefix) && list.length > 0) {
        activeDays += 1
        totalItems += list.length
      }
    }
    return { totalItems, activeDays }
  }, [itemsByDate, scale, viewYear, viewMonth])

  const monthCells = useMemo(() => buildMonthCells(viewYear, viewMonth), [viewYear, viewMonth])

  return (
    <main
      className="flex-1 h-full overflow-y-auto select-none"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    >
      <div className="max-w-[1260px] mx-auto px-10 pt-9 pb-16">
        {/* Top Editorial Header */}
        <header className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <h1
              className="font-display font-extrabold text-[40px] tracking-[-0.04em] leading-none"
              style={{ color: 'var(--text-primary)' }}
            >
              {scale === 'month' ? MONTH_NAMES[viewMonth] : String(viewYear)}
            </h1>
            <p
              className="font-display font-semibold text-[15px] tracking-[-0.01em] mt-1.5 tabular-nums"
              style={{ color: 'var(--text-secondary)' }}
            >
              {scale === 'month' ? `${viewYear}` : 'Year at a Glance'}
            </p>
          </div>

          {/* Right Controls: Navigation + Month/Year Switch */}
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => stepPeriod(-1)}
                title={scale === 'month' ? 'Previous month' : 'Previous year'}
                className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
                style={{ color: 'var(--text-secondary)' }}
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                onClick={jumpToCurrent}
                className="px-3 h-8 rounded-lg text-xs font-semibold cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
                style={{
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-strong)'
                }}
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => stepPeriod(1)}
                title={scale === 'month' ? 'Next month' : 'Next year'}
                className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
                style={{ color: 'var(--text-secondary)' }}
              >
                <ChevronRight size={16} />
              </button>
            </div>

            <div
              className="flex items-center p-0.5 rounded-lg"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                border: '1px solid var(--border-subtle)'
              }}
            >
              {(['month', 'year'] as DeskpadScale[]).map((mode) => {
                const active = scale === mode
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setScale(mode)}
                    className="px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer capitalize"
                    style={{
                      backgroundColor: active ? 'var(--bg-canvas)' : 'transparent',
                      color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                      boxShadow: active ? '0 1px 2px rgba(0,0,0,0.14)' : 'none'
                    }}
                  >
                    {mode}
                  </button>
                )
              })}
            </div>
          </div>
        </header>

        {/* Quiet Editorial Filter & Summary Strip */}
        <div className="flex flex-wrap items-center justify-between gap-4 mt-7 pb-6">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {/* Category Filter */}
            <div className="flex flex-wrap items-center gap-1">
              {CATEGORY_FILTERS.map((f) => {
                const active = categoryFilter === f.id
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setCategoryFilter(f.id)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11.5px] font-medium transition-colors cursor-pointer hover:bg-[var(--bg-hover)]"
                    style={{
                      backgroundColor: active ? 'var(--accent-coral-soft)' : 'transparent',
                      color: active ? 'var(--text-primary)' : 'var(--text-muted)'
                    }}
                  >
                    {f.dot && (
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: f.dot, opacity: active ? 1 : 0.7 }}
                      />
                    )}
                    {f.label}
                  </button>
                )
              })}
            </div>

            <span
              className="h-3.5 w-px hidden sm:block"
              style={{ backgroundColor: 'var(--border-subtle)' }}
            />

            {/* Status Filter */}
            <div className="flex items-center gap-1">
              {STATUS_FILTERS.map((sf) => {
                const active = statusFilter === sf.id
                return (
                  <button
                    key={sf.id}
                    type="button"
                    onClick={() => setStatusFilter(sf.id)}
                    className="px-2 py-1 rounded-md text-[11.5px] font-medium transition-colors cursor-pointer hover:bg-[var(--bg-hover)]"
                    style={{
                      backgroundColor: active ? 'var(--accent-coral-soft)' : 'transparent',
                      color: active ? 'var(--text-primary)' : 'var(--text-muted)'
                    }}
                  >
                    {sf.label}
                  </button>
                )
              })}
            </div>
          </div>

          <div
            className="text-xs font-medium tabular-nums"
            style={{ color: 'var(--text-secondary)' }}
          >
            {periodStats.totalItems} {periodStats.totalItems === 1 ? 'item' : 'items'} ·{' '}
            {periodStats.activeDays} {periodStats.activeDays === 1 ? 'active day' : 'active days'}
          </div>
        </div>

        {/* ================================================================
            MONTHLY DESKPAD VIEW (Open-air 7-column poster grid)
           ================================================================ */}
        {scale === 'month' ? (
          <section className="mt-2">
            {/* Weekday Columns Header: Single crisp underline per column */}
            <div className="grid grid-cols-7 gap-x-6">
              {WEEKDAYS_MON.map((letter, idx) => (
                <div
                  key={idx}
                  className="pb-2.5 text-[12px] font-semibold tracking-[0.06em]"
                  style={{
                    color: 'var(--text-secondary)',
                    borderBottom: '1px solid var(--border-strong)'
                  }}
                >
                  {letter}
                </div>
              ))}
            </div>

            {/* Current Month Days Grid (No overflow dates, generous negative space) */}
            <div className="grid grid-cols-7 gap-x-6 gap-y-8 pt-6">
              {monthCells.map((dayNum, idx) => {
                if (dayNum === null) {
                  return <div key={`empty-${idx}`} className="min-h-[108px]" />
                }

                const dateKey = makeDateKey(viewYear, viewMonth, dayNum)
                const isToday = dateKey === todayKey
                const dayItems = itemsByDate.get(dateKey) ?? []
                const hasItems = dayItems.length > 0
                const visibleItems = dayItems.slice(0, 4)
                const overflowCount = dayItems.length - visibleItems.length

                return (
                  <div key={dateKey} className="min-h-[108px] flex flex-col">
                    {/* Date Number */}
                    <div className="flex items-center justify-between mb-2">
                      <span className="relative inline-flex items-center justify-center min-w-[26px] h-[26px]">
                        <span
                          className="text-[15px] leading-none tabular-nums relative z-10"
                          style={{
                            fontWeight: isToday || hasItems ? 600 : 400,
                            color: isToday
                              ? 'var(--accent-coral)'
                              : hasItems
                                ? 'var(--text-primary)'
                                : 'var(--text-muted)',
                            opacity: isToday || hasItems ? 1 : 0.58
                          }}
                        >
                          {dayNum}
                        </span>
                        {isToday && (
                          <svg
                            aria-hidden="true"
                            viewBox="0 0 34 32"
                            className="pointer-events-none absolute -inset-1 w-[calc(100%+8px)] h-[calc(100%+8px)] overflow-visible"
                          >
                            <path
                              d="M17 2.5 C 26 1.8, 32 7.5, 31.4 16 C 30.8 24.5, 24.5 29.8, 16.4 29.3 C 7.8 28.8, 2.2 23.4, 2.8 15.2 C 3.4 7.6, 10.4 2.3, 19.2 3.3"
                              fill="none"
                              stroke="var(--accent-coral)"
                              strokeWidth="1.6"
                              strokeLinecap="round"
                              opacity="0.9"
                            />
                          </svg>
                        )}
                      </span>
                    </div>

                    {/* Clean Pill-Free Typographic Event Lines */}
                    {hasItems && (
                      <div className="space-y-1.5 min-w-0">
                        {visibleItems.map((item) => {
                          const isDone = item.status === 'done'
                          return (
                            <div
                              key={item.id}
                              className="flex items-baseline justify-between gap-2 min-w-0"
                            >
                              <div className="flex items-baseline gap-1.5 min-w-0">
                                <span
                                  className="w-[5px] h-[5px] rounded-full shrink-0 translate-y-[-1px]"
                                  style={
                                    item.is_external_gcal
                                      ? {
                                          border: '1.2px solid var(--text-muted)',
                                          backgroundColor: 'transparent'
                                        }
                                      : {
                                          backgroundColor: item.category
                                            ? CATEGORY_META[item.category].color
                                            : 'var(--text-muted)'
                                        }
                                  }
                                />
                                <span
                                  className="text-[11.5px] leading-snug truncate"
                                  style={{
                                    color: isDone ? 'var(--text-muted)' : 'var(--text-primary)',
                                    textDecoration: isDone ? 'line-through' : 'none',
                                    opacity: isDone ? 0.72 : 0.92
                                  }}
                                >
                                  {item.title}
                                </span>
                              </div>
                              {item.scheduled_start && (
                                <span
                                  className="text-[10.5px] tabular-nums shrink-0"
                                  style={{ color: 'var(--text-muted)' }}
                                >
                                  {formatTimeShort(item.scheduled_start)}
                                </span>
                              )}
                            </div>
                          )
                        })}

                        {overflowCount > 0 && (
                          <div
                            className="text-[10.5px] font-medium pl-3 pt-0.5 tabular-nums"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            +{overflowCount} more
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </section>
        ) : (
          /* ================================================================
             YEARLY AT-A-GLANCE VIEW (12-Month Swiss Poster Wall Calendar)
             ================================================================ */
          <section className="mt-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-10 gap-y-11">
            {MONTH_NAMES.map((monthName, mIdx) => {
              const cells = buildMonthCells(viewYear, mIdx)
              const monthPrefix = `${viewYear}-${String(mIdx + 1).padStart(2, '0')}-`
              let monthItemCount = 0
              for (const [key, list] of itemsByDate) {
                if (key.startsWith(monthPrefix)) {
                  monthItemCount += list.length
                }
              }

              return (
                <div key={monthName} className="flex flex-col">
                  {/* Month Header (click zooms into Month view) */}
                  <button
                    type="button"
                    onClick={() => {
                      setViewMonth(mIdx)
                      setScale('month')
                    }}
                    className="flex items-baseline justify-between pb-2 mb-2.5 text-left cursor-pointer group"
                    style={{ borderBottom: '1px solid var(--border-strong)' }}
                  >
                    <span
                      className="font-display font-bold text-[15px] tracking-[-0.02em] group-hover:underline"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {monthName}
                    </span>
                    {monthItemCount > 0 && (
                      <span
                        className="text-[11px] font-medium tabular-nums"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {monthItemCount}
                      </span>
                    )}
                  </button>

                  {/* Mini Weekday Letters */}
                  <div className="grid grid-cols-7 gap-y-1 text-center mb-1.5">
                    {WEEKDAYS_MON.map((letter, wIdx) => (
                      <span
                        key={wIdx}
                        className="text-[10px] font-semibold"
                        style={{ color: 'var(--text-muted)', opacity: 0.72 }}
                      >
                        {letter}
                      </span>
                    ))}
                  </div>

                  {/* Mini Days Matrix */}
                  <div className="grid grid-cols-7 gap-y-1.5 text-center">
                    {cells.map((dayNum, cIdx) => {
                      if (dayNum === null) {
                        return <span key={`y-empty-${cIdx}`} className="h-7" />
                      }

                      const dateKey = makeDateKey(viewYear, mIdx, dayNum)
                      const isToday = dateKey === todayKey
                      const dayItems = itemsByDate.get(dateKey) ?? []
                      const count = dayItems.length
                      const dotCount = Math.min(3, count)

                      const hoverSummary =
                        count > 0
                          ? dayItems
                              .map((it) =>
                                it.scheduled_start
                                  ? `${formatTimeShort(it.scheduled_start)} ${it.title}`
                                  : it.title
                              )
                              .join('\n')
                          : undefined

                      return (
                        <div
                          key={dateKey}
                          title={hoverSummary}
                          className="h-7 flex flex-col items-center justify-center relative"
                        >
                          <span
                            className="relative inline-flex items-center justify-center w-6 h-6 text-[12px] leading-none tabular-nums"
                            style={{
                              fontWeight: isToday || count > 0 ? 600 : 400,
                              color: isToday
                                ? 'var(--accent-coral)'
                                : count > 0
                                  ? 'var(--text-primary)'
                                  : 'var(--text-muted)',
                              opacity: isToday || count > 0 ? 1 : 0.52
                            }}
                          >
                            {dayNum}
                            {isToday && (
                              <svg
                                aria-hidden="true"
                                viewBox="0 0 28 28"
                                className="pointer-events-none absolute inset-0 w-full h-full overflow-visible"
                              >
                                <path
                                  d="M14 2 C 21.5 1.5, 26.5 6.8, 26 14 C 25.5 21.2, 20.5 26, 13.5 25.6 C 6.4 25.2, 1.8 20.4, 2.3 13.4 C 2.8 6.8, 8.6 1.9, 15.8 2.8"
                                  fill="none"
                                  stroke="var(--accent-coral)"
                                  strokeWidth="1.5"
                                  strokeLinecap="round"
                                />
                              </svg>
                            )}
                          </span>

                          {/* Activity Density Dots (1 to 3 crisp micro-dots) */}
                          <span className="h-[4px] flex items-center justify-center gap-[2px] mt-[1px]">
                            {dotCount > 0 &&
                              Array.from({ length: dotCount }).map((_, dIdx) => (
                                <span
                                  key={dIdx}
                                  className="w-[3px] h-[3px] rounded-full"
                                  style={{
                                    backgroundColor: isToday
                                      ? 'var(--accent-coral)'
                                      : 'var(--text-secondary)'
                                  }}
                                />
                              ))}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </section>
        )}
      </div>
    </main>
  )
}
