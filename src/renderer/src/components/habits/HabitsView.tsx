import { useMemo, useState } from 'react'
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Flame,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X
} from 'lucide-react'
import type { CreateHabitInput, Habit, HabitKind, HabitLog } from '@shared/types'
import { useJotStore } from '@renderer/store/useJotStore'
import {
  addDays,
  formatDateKey,
  formatDateSpan,
  formatWeekdayShort,
  getCalendarDays,
  getTodayKey,
  parseDateKey
} from '@renderer/utils/dateUtils'
import {
  buildMonthGridMondayFirst,
  buildYearHeatmapWeeks,
  computeHabitStats,
  formatCountValue,
  getHeatIntensityOpacity
} from '@renderer/utils/habitUtils'
import { playPencilCheck } from '@renderer/utils/sound'

type HabitViewScale = 'year' | 'month' | 'week'

const HABIT_COLORS = [
  '#7C3AED', // Royal Violet (HabitHeat vibe)
  '#6366F1', // Electric Indigo
  '#10B981', // Emerald
  '#84CC16', // Highlighter Lime (Scribble vibe)
  '#2563EB', // Cobalt
  '#0D9488', // Deep Teal
  '#E11D48', // Ruby Rose
  '#EA580C' // Burnt Copper
]

const WEEKDAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

interface HabitStarter {
  label: string
  subtitle: string
  input: CreateHabitInput
}

const STARTER_HABITS: HabitStarter[] = [
  {
    label: 'Reading',
    subtitle: 'Countable · 20 pages/day',
    input: {
      name: 'Reading',
      cue: 'Read a little, even on busy days',
      color: '#7C3AED',
      kind: 'count',
      target_value: 20,
      unit: 'pages'
    }
  },
  {
    label: 'Workout',
    subtitle: 'Daily check-in · Yes / No',
    input: {
      name: 'Workout',
      cue: 'Move my body for at least 20 minutes',
      color: '#10B981',
      kind: 'boolean'
    }
  },
  {
    label: 'Meditation',
    subtitle: 'Daily check-in · Yes / No',
    input: {
      name: 'Meditation',
      cue: '10 minutes of quiet before screens',
      color: '#0D9488',
      kind: 'boolean'
    }
  }
]

interface QuickLogTarget {
  habit: Habit
  dateKey: string
  currentValue: number
}

export function HabitsView(): React.JSX.Element {
  const habits = useJotStore((s) => s.habits)
  const habitLogs = useJotStore((s) => s.habitLogs)
  const setHabitLog = useJotStore((s) => s.setHabitLog)
  const deleteHabit = useJotStore((s) => s.deleteHabit)

  const todayKey = getTodayKey()
  const now = new Date()

  const [scale, setScale] = useState<HabitViewScale>('year')
  const [viewYear, setViewYear] = useState<number>(now.getFullYear())
  const [viewMonth, setViewMonth] = useState<number>(now.getMonth())
  const [weekAnchorKey, setWeekAnchorKey] = useState<string>(todayKey)

  const [modalState, setModalState] = useState<
    | { open: false }
    | { open: true; mode: 'create'; seed?: CreateHabitInput; key: string }
    | { open: true; mode: 'edit'; habit: Habit; key: string }
  >({ open: false })

  const [quickLogTarget, setQuickLogTarget] = useState<QuickLogTarget | null>(null)

  const logsByHabit = useMemo(() => {
    const map = new Map<string, HabitLog[]>()
    for (const log of habitLogs) {
      const list = map.get(log.habit_id) ?? []
      list.push(log)
      map.set(log.habit_id, list)
    }
    return map
  }, [habitLogs])

  const logValueLookup = useMemo(() => {
    const map = new Map<string, Map<string, number>>()
    for (const log of habitLogs) {
      let inner = map.get(log.habit_id)
      if (!inner) {
        inner = new Map<string, number>()
        map.set(log.habit_id, inner)
      }
      inner.set(log.log_date, log.value)
    }
    return map
  }, [habitLogs])

  const yearHeatmap = useMemo(() => buildYearHeatmapWeeks(viewYear), [viewYear])
  const monthCells = useMemo(
    () => buildMonthGridMondayFirst(viewYear, viewMonth),
    [viewYear, viewMonth]
  )
  const weekDays = useMemo(() => getCalendarDays(weekAnchorKey, 'week'), [weekAnchorKey])
  const weekDayKeys = useMemo(() => weekDays.map(formatDateKey), [weekDays])

  const handleCellAction = (habit: Habit, dateKey: string): void => {
    const currentValue = logValueLookup.get(habit.id)?.get(dateKey) ?? 0
    if (habit.kind === 'boolean') {
      const next = currentValue > 0 ? 0 : 1
      if (next > 0) playPencilCheck()
      void setHabitLog(habit.id, dateKey, next)
    } else {
      setQuickLogTarget({ habit, dateKey, currentValue })
    }
  }

  const stepPeriod = (dir: -1 | 1): void => {
    if (scale === 'year') {
      setViewYear((y) => y + dir)
    } else if (scale === 'month') {
      const d = new Date(viewYear, viewMonth + dir, 1)
      setViewYear(d.getFullYear())
      setViewMonth(d.getMonth())
    } else {
      setWeekAnchorKey(formatDateKey(addDays(parseDateKey(weekAnchorKey), dir * 7)))
    }
  }

  const jumpToCurrent = (): void => {
    const cur = new Date()
    setViewYear(cur.getFullYear())
    setViewMonth(cur.getMonth())
    setWeekAnchorKey(getTodayKey())
  }

  const periodLabel =
    scale === 'year'
      ? String(viewYear)
      : scale === 'month'
        ? new Date(viewYear, viewMonth, 1).toLocaleDateString('en-US', {
            month: 'long',
            year: 'numeric'
          })
        : formatDateSpan(weekDayKeys[0], weekDayKeys[weekDayKeys.length - 1])

  const openCreate = (seed?: CreateHabitInput): void => {
    setModalState({ open: true, mode: 'create', seed, key: `create-${Date.now()}` })
  }

  const openEdit = (habit: Habit): void => {
    setModalState({ open: true, mode: 'edit', habit, key: `edit-${habit.id}` })
  }

  return (
    <main
      className="flex-1 flex flex-col h-full min-w-0 overflow-hidden select-none"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    >
      {/* Top Header */}
      <header
        className="flex flex-wrap items-center justify-between gap-4 px-7 py-4 shrink-0"
        style={{ borderBottom: '1px solid var(--border-subtle)' }}
      >
        <div className="flex items-center gap-3">
          <h1
            className="font-display font-extrabold text-[24px] tracking-[-0.03em] leading-none"
            style={{ color: 'var(--text-primary)' }}
          >
            Habits
          </h1>
          <span
            className="px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              color: 'var(--text-secondary)',
              border: '1px solid var(--border-subtle)'
            }}
          >
            {habits.length} {habits.length === 1 ? 'habit' : 'habits'}
          </span>
        </div>

        {/* Center Period Controls */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => stepPeriod(-1)}
            title="Previous"
            className="w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer hover:bg-[var(--bg-hover)]"
            style={{ color: 'var(--text-secondary)' }}
          >
            <ChevronLeft size={16} />
          </button>
          <button
            type="button"
            onClick={jumpToCurrent}
            title="Jump to current period"
            className="px-3 py-1 rounded-lg text-[13px] font-semibold tabular-nums cursor-pointer hover:bg-[var(--bg-hover)] min-w-[110px] text-center"
            style={{
              color: 'var(--text-primary)',
              backgroundColor: 'var(--bg-elevated)',
              border: '1px solid var(--border-subtle)'
            }}
          >
            {periodLabel}
          </button>
          <button
            type="button"
            onClick={() => stepPeriod(1)}
            title="Next"
            className="w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer hover:bg-[var(--bg-hover)]"
            style={{ color: 'var(--text-secondary)' }}
          >
            <ChevronRight size={16} />
          </button>
        </div>

        {/* Right: Year / Month / Week Switcher + New Habit */}
        <div className="flex items-center gap-2.5">
          <div
            className="inline-flex items-center p-0.5 rounded-xl"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              border: '1px solid var(--border-subtle)'
            }}
          >
            {(['year', 'month', 'week'] as HabitViewScale[]).map((mode) => {
              const active = scale === mode
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setScale(mode)}
                  className="px-3 py-1 rounded-[9px] text-xs font-semibold capitalize cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--bg-canvas)' : 'transparent',
                    color: active ? 'var(--text-primary)' : 'var(--text-secondary)'
                  }}
                >
                  {mode}
                </button>
              )
            })}
          </div>

          <button
            type="button"
            onClick={() => openCreate()}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-opacity hover:opacity-90"
            style={{
              backgroundColor: 'var(--accent-coral)',
              color: 'var(--accent-coral-fg)'
            }}
          >
            <Plus size={14} strokeWidth={2.4} />
            New Habit
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto px-7 py-6">
        <div className="max-w-[1140px] mx-auto">
          {habits.length === 0 ? (
            <div className="max-w-2xl mx-auto space-y-6 py-8">
              <div
                className="rounded-2xl p-7 text-center"
                style={{
                  backgroundColor: 'var(--bg-sidebar)',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                <div
                  className="w-11 h-11 rounded-2xl mx-auto mb-3 flex items-center justify-center"
                  style={{
                    backgroundColor: 'var(--accent-coral-soft)',
                    color: 'var(--accent-coral)'
                  }}
                >
                  <Flame size={21} strokeWidth={2} />
                </div>
                <h2
                  className="font-display font-bold text-[18px]"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Track consistency, one day at a time
                </h2>
                <p
                  className="text-[13px] mt-1.5 max-w-md mx-auto leading-relaxed"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Build visual year heatmaps, scribble off monthly calendars, or check off your week
                  in seconds. Supports both 1-click Yes/No and countable habits.
                </p>
              </div>

              <div>
                <div
                  className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider mb-3"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <Sparkles size={12} />
                  Quick-start habits
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {STARTER_HABITS.map((tpl) => (
                    <button
                      key={tpl.label}
                      type="button"
                      onClick={() => openCreate(tpl.input)}
                      className="text-left p-4 rounded-xl transition-colors cursor-pointer hover:bg-[var(--bg-hover)]"
                      style={{
                        backgroundColor: 'var(--bg-sidebar)',
                        border: '1px solid var(--border-subtle)'
                      }}
                    >
                      <div className="flex items-center gap-2 mb-1.5">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: tpl.input.color }}
                        />
                        <span
                          className="text-[14px] font-semibold"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {tpl.label}
                        </span>
                      </div>
                      <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                        {tpl.subtitle}
                      </div>
                      <div
                        className="text-[11px] italic mt-2 truncate"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {tpl.input.cue}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : scale === 'year' ? (
            /* ============================================================
               YEAR VIEW: HabitHeat-Style Contribution Heatmap Cards
               ============================================================ */
            <div className="space-y-5">
              {habits.map((habit) => {
                const logs = logsByHabit.get(habit.id) ?? []
                const valueMap = logValueLookup.get(habit.id) ?? new Map<string, number>()
                const stats = computeHabitStats(habit, logs, viewYear, todayKey)
                const todayVal = valueMap.get(todayKey) ?? 0
                const doneToday = todayVal > 0

                return (
                  <section
                    key={habit.id}
                    className="group rounded-2xl p-5 space-y-4"
                    style={{
                      backgroundColor: 'var(--bg-sidebar)',
                      border: '1px solid var(--border-subtle)'
                    }}
                  >
                    {/* Card Header */}
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2.5">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: habit.color }}
                          />
                          <h2
                            className="font-display font-bold text-[18px] tracking-[-0.02em] truncate"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            {habit.name}
                          </h2>
                          {habit.kind === 'count' && habit.target_value && (
                            <span
                              className="text-[11px] font-medium px-2 py-0.5 rounded-md tabular-nums"
                              style={{
                                backgroundColor: 'var(--bg-elevated)',
                                color: 'var(--text-secondary)'
                              }}
                            >
                              Goal: {formatCountValue(habit.target_value)} {habit.unit || 'units'}
                            </span>
                          )}
                        </div>
                        {habit.cue && (
                          <p
                            className="text-[12.5px] mt-1 pl-5"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            {habit.cue}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEdit(habit)}
                          title="Edit habit"
                          className="p-1.5 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer hover:bg-[var(--bg-hover)]"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          <Pencil size={13.5} />
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteHabit(habit.id)}
                          title="Delete habit"
                          className="p-1.5 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          <Trash2 size={13.5} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCellAction(habit, todayKey)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-all active:scale-95 ml-1"
                          style={{
                            backgroundColor: doneToday ? habit.color : 'var(--bg-elevated)',
                            color: doneToday ? '#ffffff' : 'var(--text-primary)',
                            border: doneToday
                              ? `1px solid ${habit.color}`
                              : '1px solid var(--border-strong)'
                          }}
                        >
                          {doneToday ? (
                            <>
                              <Check size={13} strokeWidth={2.6} />
                              {habit.kind === 'count'
                                ? `${formatCountValue(todayVal)} ${habit.unit || 'logged'}`
                                : 'Done today'}
                            </>
                          ) : (
                            <>
                              <Plus size={13} strokeWidth={2.4} />
                              Log today
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {/* 53-Week Monday-First Heatmap Grid */}
                    <div className="overflow-x-auto pb-1">
                      <div className="inline-block min-w-full">
                        {/* Month Labels */}
                        <div className="flex items-center pl-6 mb-1.5 relative h-3.5">
                          {yearHeatmap.monthLabels.map((m) => (
                            <span
                              key={`${m.label}-${m.colIndex}`}
                              className="absolute text-[10.5px] font-medium"
                              style={{
                                left: `${24 + m.colIndex * 16}px`,
                                color: 'var(--text-muted)'
                              }}
                            >
                              {m.label}
                            </span>
                          ))}
                        </div>

                        <div className="flex items-start gap-2">
                          {/* Weekday Row Labels (M T W T F S S) */}
                          <div className="flex flex-col gap-[3px] w-4 shrink-0 pt-[1px]">
                            {WEEKDAY_LETTERS.map((letter, idx) => (
                              <span
                                key={idx}
                                className="h-[13px] leading-[13px] text-[10px] font-medium text-right"
                                style={{ color: 'var(--text-muted)' }}
                              >
                                {letter}
                              </span>
                            ))}
                          </div>

                          {/* Heatmap Columns */}
                          <div className="flex gap-[3px]">
                            {yearHeatmap.weeks.map((week, wIdx) => (
                              <div key={wIdx} className="flex flex-col gap-[3px]">
                                {week.map((cell) => {
                                  if (!cell.inYear) {
                                    return <div key={cell.dateKey} className="w-[13px] h-[13px]" />
                                  }
                                  const val = valueMap.get(cell.dateKey)
                                  const heatOpacity = getHeatIntensityOpacity(
                                    habit,
                                    val,
                                    stats.maxValue
                                  )
                                  const isToday = cell.dateKey === todayKey
                                  const isFuture = cell.dateKey > todayKey
                                  const tooltip =
                                    val && val > 0
                                      ? `${cell.dateKey} · ${
                                          habit.kind === 'count'
                                            ? `${formatCountValue(val)} ${habit.unit || ''}`.trim()
                                            : 'Completed'
                                        }`
                                      : `${cell.dateKey} · Click to log`

                                  return (
                                    <button
                                      key={cell.dateKey}
                                      type="button"
                                      disabled={isFuture}
                                      title={isFuture ? cell.dateKey : tooltip}
                                      onClick={() => handleCellAction(habit, cell.dateKey)}
                                      className={`w-[13px] h-[13px] rounded-[3.5px] transition-transform ${
                                        isFuture
                                          ? 'opacity-35 cursor-default'
                                          : 'cursor-pointer hover:scale-125'
                                      }`}
                                      style={{
                                        backgroundColor:
                                          heatOpacity > 0 ? habit.color : 'var(--bg-elevated)',
                                        opacity:
                                          heatOpacity > 0 ? heatOpacity : isFuture ? 0.35 : 1,
                                        boxShadow: isToday
                                          ? `0 0 0 1.5px var(--bg-sidebar), 0 0 0 3px ${habit.color}`
                                          : 'none'
                                      }}
                                    />
                                  )
                                })}
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Clean Stats Footer */}
                    <div
                      className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-3 text-xs tabular-nums"
                      style={{ borderTop: '1px solid var(--border-subtle)' }}
                    >
                      <div className="flex items-center gap-1.5">
                        <Flame size={13} style={{ color: habit.color }} />
                        <span style={{ color: 'var(--text-muted)' }}>Streak:</span>
                        <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
                          {stats.currentStreak}d
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <span style={{ color: 'var(--text-muted)' }}>Longest:</span>
                        <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                          {stats.longestStreak}d
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <span style={{ color: 'var(--text-muted)' }}>Rate ({viewYear}):</span>
                        <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                          {stats.completionRatePct}%
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <span style={{ color: 'var(--text-muted)' }}>Total ({viewYear}):</span>
                        <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                          {habit.kind === 'count'
                            ? `${formatCountValue(stats.yearTotalValue)} ${habit.unit || 'units'}`
                            : `${stats.yearDaysLogged} ${stats.yearDaysLogged === 1 ? 'day' : 'days'}`}
                        </span>
                      </div>

                      {habit.kind === 'count' && stats.yearDaysLogged > 0 && (
                        <div className="flex items-center gap-1.5">
                          <span style={{ color: 'var(--text-muted)' }}>Avg:</span>
                          <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                            {formatCountValue(stats.yearAverageValue)} {habit.unit || ''}/day
                          </span>
                        </div>
                      )}
                    </div>
                  </section>
                )
              })}
            </div>
          ) : scale === 'month' ? (
            /* ============================================================
               MONTH VIEW: Hand-Drawn Scribble Calendar Cards (Image 3 Vibe)
               ============================================================ */
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {habits.map((habit) => {
                const logs = logsByHabit.get(habit.id) ?? []
                const valueMap = logValueLookup.get(habit.id) ?? new Map<string, number>()
                const stats = computeHabitStats(habit, logs, viewYear, todayKey)
                const monthPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-`
                const monthDaysLogged = logs.filter(
                  (l) => l.value > 0 && l.log_date.startsWith(monthPrefix)
                ).length
                const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()

                return (
                  <section
                    key={habit.id}
                    className="group rounded-2xl p-5 flex flex-col gap-4"
                    style={{
                      backgroundColor: 'var(--bg-sidebar)',
                      border: '1px solid var(--border-subtle)'
                    }}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: habit.color }}
                          />
                          <h2
                            className="font-display font-bold text-[17px] tracking-[-0.02em] truncate"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            {habit.name}
                          </h2>
                        </div>
                        {habit.cue && (
                          <p
                            className="text-xs mt-0.5 pl-4 truncate"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            {habit.cue}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className="text-xs font-semibold tabular-nums px-2 py-0.5 rounded-md"
                          style={{
                            backgroundColor: 'var(--bg-elevated)',
                            color: 'var(--text-secondary)'
                          }}
                        >
                          {monthDaysLogged}/{daysInMonth}
                        </span>
                        <button
                          type="button"
                          onClick={() => openEdit(habit)}
                          title="Edit habit"
                          className="p-1.5 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer hover:bg-[var(--bg-hover)]"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          <Pencil size={13} />
                        </button>
                      </div>
                    </div>

                    {/* Weekday Headers */}
                    <div className="grid grid-cols-7 gap-1.5 text-center">
                      {WEEKDAY_LETTERS.map((letter, i) => (
                        <span
                          key={i}
                          className="text-[10.5px] font-semibold uppercase"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {letter}
                        </span>
                      ))}
                    </div>

                    {/* Monthly Calendar Grid with Hand-Drawn Scribble Marks */}
                    <div className="grid grid-cols-7 gap-1.5">
                      {monthCells.map((cell, idx) => {
                        if (!cell.dateKey || cell.dayNumber === null) {
                          return <div key={`empty-${idx}`} className="h-10" />
                        }
                        const val = valueMap.get(cell.dateKey) ?? 0
                        const isDone = val > 0
                        const isToday = cell.dateKey === todayKey
                        const isFuture = cell.dateKey > todayKey
                        const heatOpacity = getHeatIntensityOpacity(habit, val, stats.maxValue)

                        return (
                          <button
                            key={cell.dateKey}
                            type="button"
                            disabled={isFuture}
                            onClick={() => handleCellAction(habit, cell.dateKey!)}
                            title={
                              isDone && habit.kind === 'count'
                                ? `${cell.dateKey}: ${formatCountValue(val)} ${habit.unit}`
                                : cell.dateKey
                            }
                            className={`relative h-10 rounded-xl flex flex-col items-center justify-center transition-transform ${
                              isFuture
                                ? 'opacity-35 cursor-default'
                                : 'cursor-pointer active:scale-95 hover:bg-[var(--bg-hover)]'
                            }`}
                            style={{
                              border: isToday
                                ? `1.5px solid ${habit.color}`
                                : '1px solid transparent',
                              backgroundColor: isToday && !isDone ? 'var(--bg-elevated)' : undefined
                            }}
                          >
                            {/* Hand-drawn highlighter backdrop + zigzag pencil scribble when done */}
                            {isDone && (
                              <>
                                <span
                                  aria-hidden="true"
                                  className="pointer-events-none absolute inset-[2px] rounded-[10px]"
                                  style={{
                                    backgroundColor: habit.color,
                                    opacity: Math.max(0.24, heatOpacity * 0.34)
                                  }}
                                />
                                <svg
                                  aria-hidden="true"
                                  viewBox="0 0 40 36"
                                  className="pointer-events-none absolute inset-0 w-full h-full p-1"
                                >
                                  <path
                                    d="M6 12 C14 9, 25 8, 33 10 C22 14, 10 16, 7 19 C17 17, 29 17, 34 19 C23 22, 12 24, 9 27 C19 25, 28 25, 33 26"
                                    fill="none"
                                    stroke={habit.color}
                                    strokeWidth="2.1"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    opacity={Math.max(0.55, heatOpacity)}
                                  />
                                </svg>
                              </>
                            )}

                            <span
                              className="relative z-10 text-[12.5px] font-semibold tabular-nums leading-none"
                              style={{
                                color: isDone
                                  ? 'var(--text-primary)'
                                  : isToday
                                    ? habit.color
                                    : 'var(--text-secondary)'
                              }}
                            >
                              {cell.dayNumber}
                            </span>

                            {isDone && habit.kind === 'count' && (
                              <span
                                className="relative z-10 text-[9px] font-bold tabular-nums leading-none mt-0.5"
                                style={{ color: 'var(--text-primary)' }}
                              >
                                {formatCountValue(val)}
                              </span>
                            )}
                          </button>
                        )
                      })}
                    </div>

                    {/* Footer Streak */}
                    <div
                      className="flex items-center justify-between pt-3 text-xs tabular-nums"
                      style={{ borderTop: '1px solid var(--border-subtle)' }}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Flame size={13} style={{ color: habit.color }} />
                        <span style={{ color: 'var(--text-muted)' }}>Streak:</span>
                        <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
                          {stats.currentStreak}d
                        </span>
                      </span>
                      <span style={{ color: 'var(--text-muted)' }}>
                        Best:{' '}
                        <strong style={{ color: 'var(--text-primary)' }}>
                          {stats.longestStreak}d
                        </strong>
                      </span>
                    </div>
                  </section>
                )
              })}
            </div>
          ) : (
            /* ============================================================
               WEEK VIEW: Fast Mon–Sun Check-In Matrix
               ============================================================ */
            <section
              className="rounded-2xl overflow-hidden"
              style={{
                backgroundColor: 'var(--bg-sidebar)',
                border: '1px solid var(--border-subtle)'
              }}
            >
              {/* Matrix Header */}
              <div
                className="grid items-center px-5 py-3.5"
                style={{
                  gridTemplateColumns: 'minmax(200px, 1.5fr) repeat(7, 56px) 92px',
                  borderBottom: '1px solid var(--border-subtle)'
                }}
              >
                <span
                  className="text-[11px] font-bold uppercase tracking-wider"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Habit
                </span>
                {weekDays.map((day, idx) => {
                  const key = weekDayKeys[idx]
                  const isToday = key === todayKey
                  return (
                    <div key={key} className="flex flex-col items-center">
                      <span
                        className="text-[10px] font-semibold uppercase"
                        style={{ color: isToday ? 'var(--accent-coral)' : 'var(--text-muted)' }}
                      >
                        {formatWeekdayShort(day)}
                      </span>
                      <span
                        className="text-[13px] font-bold tabular-nums mt-0.5"
                        style={{ color: isToday ? 'var(--accent-coral)' : 'var(--text-primary)' }}
                      >
                        {day.getDate()}
                      </span>
                    </div>
                  )
                })}
                <span
                  className="text-[11px] font-bold uppercase tracking-wider text-right"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Week
                </span>
              </div>

              {/* Matrix Rows */}
              <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {habits.map((habit) => {
                  const logs = logsByHabit.get(habit.id) ?? []
                  const valueMap = logValueLookup.get(habit.id) ?? new Map<string, number>()
                  const stats = computeHabitStats(habit, logs, viewYear, todayKey)
                  const weekHits = weekDayKeys.filter((k) => (valueMap.get(k) ?? 0) > 0).length

                  return (
                    <div
                      key={habit.id}
                      className="group grid items-center px-5 py-3 transition-colors hover:bg-[var(--bg-hover)]"
                      style={{
                        gridTemplateColumns: 'minmax(200px, 1.5fr) repeat(7, 56px) 92px',
                        borderColor: 'var(--border-subtle)'
                      }}
                    >
                      {/* Habit Title + Cue */}
                      <div className="flex items-center gap-2.5 pr-4 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: habit.color }}
                        />
                        <div className="min-w-0 flex-1">
                          <div
                            className="text-[14px] font-semibold truncate"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            {habit.name}
                          </div>
                          {habit.cue && (
                            <div
                              className="text-[11.5px] truncate"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              {habit.cue}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => openEdit(habit)}
                          title="Edit habit"
                          className="p-1 rounded-md opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer hover:bg-[var(--bg-active)]"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          <Pencil size={12.5} />
                        </button>
                      </div>

                      {/* 7 Day Check-In Buttons */}
                      {weekDayKeys.map((dateKey) => {
                        const val = valueMap.get(dateKey) ?? 0
                        const isDone = val > 0
                        const isToday = dateKey === todayKey
                        const isFuture = dateKey > todayKey
                        const heatOpacity = getHeatIntensityOpacity(habit, val, stats.maxValue)

                        return (
                          <div key={dateKey} className="flex items-center justify-center">
                            <button
                              type="button"
                              disabled={isFuture}
                              onClick={() => handleCellAction(habit, dateKey)}
                              title={
                                isDone && habit.kind === 'count'
                                  ? `${formatCountValue(val)} ${habit.unit}`
                                  : dateKey
                              }
                              className={`w-9 h-9 rounded-xl flex items-center justify-center text-[11.5px] font-bold tabular-nums transition-all ${
                                isFuture
                                  ? 'opacity-30 cursor-default'
                                  : 'cursor-pointer active:scale-90 hover:scale-105'
                              }`}
                              style={{
                                backgroundColor: isDone ? habit.color : 'var(--bg-elevated)',
                                opacity: isDone ? heatOpacity : isFuture ? 0.3 : 1,
                                color: isDone ? '#ffffff' : 'var(--text-muted)',
                                border: isToday
                                  ? `1.5px solid ${habit.color}`
                                  : '1px solid var(--border-subtle)'
                              }}
                            >
                              {isDone ? (
                                habit.kind === 'count' ? (
                                  formatCountValue(val)
                                ) : (
                                  <Check size={16} strokeWidth={2.8} />
                                )
                              ) : null}
                            </button>
                          </div>
                        )
                      })}

                      {/* Right Week Summary + Streak */}
                      <div className="flex flex-col items-end tabular-nums">
                        <span
                          className="text-[13px] font-bold"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {weekHits}/7
                        </span>
                        <span
                          className="inline-flex items-center gap-1 text-[11px]"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          <Flame size={10.5} style={{ color: habit.color }} />
                          {stats.currentStreak}d
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Habit Create / Edit Modal */}
      {modalState.open && (
        <HabitEditorModal
          key={modalState.key}
          mode={modalState.mode}
          habit={modalState.mode === 'edit' ? modalState.habit : null}
          seed={modalState.mode === 'create' ? modalState.seed : undefined}
          onClose={() => setModalState({ open: false })}
        />
      )}

      {/* Quick Count Log Popover Modal */}
      {quickLogTarget && (
        <CountLogModal
          key={`${quickLogTarget.habit.id}-${quickLogTarget.dateKey}`}
          target={quickLogTarget}
          onClose={() => setQuickLogTarget(null)}
        />
      )}
    </main>
  )
}

interface HabitEditorModalProps {
  mode: 'create' | 'edit'
  habit: Habit | null
  seed?: CreateHabitInput
  onClose: () => void
}

function HabitEditorModal({
  mode,
  habit,
  seed,
  onClose
}: HabitEditorModalProps): React.JSX.Element {
  const createHabit = useJotStore((s) => s.createHabit)
  const updateHabit = useJotStore((s) => s.updateHabit)
  const deleteHabit = useJotStore((s) => s.deleteHabit)

  const [name, setName] = useState(habit?.name ?? seed?.name ?? '')
  const [cue, setCue] = useState(habit?.cue ?? seed?.cue ?? '')
  const [color, setColor] = useState(habit?.color ?? seed?.color ?? HABIT_COLORS[0])
  const [kind, setKind] = useState<HabitKind>(habit?.kind ?? seed?.kind ?? 'boolean')
  const [targetValue, setTargetValue] = useState<string>(
    habit?.target_value
      ? String(habit.target_value)
      : seed?.target_value
        ? String(seed.target_value)
        : ''
  )
  const [unit, setUnit] = useState(habit?.unit ?? seed?.unit ?? '')
  const [saving, setSaving] = useState(false)

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    const cleanName = name.trim()
    if (!cleanName || saving) return
    setSaving(true)
    try {
      const parsedTarget = Number(targetValue)
      const safeTarget =
        kind === 'count' && Number.isFinite(parsedTarget) && parsedTarget > 0 ? parsedTarget : null

      if (mode === 'edit' && habit) {
        await updateHabit({
          id: habit.id,
          name: cleanName,
          cue: cue.trim(),
          color,
          kind,
          target_value: safeTarget,
          unit: kind === 'count' ? unit.trim() : ''
        })
      } else {
        await createHabit({
          name: cleanName,
          cue: cue.trim(),
          color,
          kind,
          target_value: safeTarget,
          unit: kind === 'count' ? unit.trim() : ''
        })
      }
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.55)' }}
      onClick={onClose}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[420px] rounded-2xl overflow-hidden animate-modal-in"
        style={{
          backgroundColor: 'var(--bg-sidebar)',
          border: '1px solid var(--border-strong)',
          boxShadow: 'var(--shadow-modal)'
        }}
      >
        <div
          className="flex items-center justify-between px-5 py-4"
          style={{ borderBottom: '1px solid var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2">
            <Flame size={15} style={{ color }} />
            <h2
              className="font-display font-bold text-[16px]"
              style={{ color: 'var(--text-primary)' }}
            >
              {mode === 'edit' ? 'Edit Habit' : 'New Habit'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg cursor-pointer hover:bg-[var(--bg-hover)]"
            style={{ color: 'var(--text-muted)' }}
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div>
            <label
              className="block text-[11px] font-bold uppercase tracking-wider mb-1.5"
              style={{ color: 'var(--text-muted)' }}
            >
              Habit Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Reading, Workout, Meditation..."
              autoFocus
              required
              className="w-full px-3 py-2 rounded-xl text-[14px] font-medium outline-none"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-strong)'
              }}
            />
          </div>

          <div>
            <label
              className="block text-[11px] font-bold uppercase tracking-wider mb-1.5"
              style={{ color: 'var(--text-muted)' }}
            >
              Cue or Motivation (Optional)
            </label>
            <input
              type="text"
              value={cue}
              onChange={(e) => setCue(e.target.value)}
              placeholder="e.g. Read a little, even on busy days"
              className="w-full px-3 py-2 rounded-xl text-[13px] outline-none"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-strong)'
              }}
            />
          </div>

          {/* Color Swatches */}
          <div>
            <label
              className="block text-[11px] font-bold uppercase tracking-wider mb-2"
              style={{ color: 'var(--text-muted)' }}
            >
              Heatmap Color
            </label>
            <div className="flex items-center justify-between gap-2">
              {HABIT_COLORS.map((hex) => {
                const active = color === hex
                return (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setColor(hex)}
                    className="w-7 h-7 rounded-full flex items-center justify-center cursor-pointer transition-transform hover:scale-110"
                    style={{
                      backgroundColor: hex,
                      boxShadow: active ? `0 0 0 2px var(--bg-sidebar), 0 0 0 4px ${hex}` : 'none'
                    }}
                  >
                    {active && <Check size={12} color="#fff" strokeWidth={3} />}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Tracking Type */}
          <div>
            <label
              className="block text-[11px] font-bold uppercase tracking-wider mb-1.5"
              style={{ color: 'var(--text-muted)' }}
            >
              Tracking Mode
            </label>
            <div
              className="grid grid-cols-2 gap-1.5 p-1 rounded-xl"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                border: '1px solid var(--border-subtle)'
              }}
            >
              {(
                [
                  { id: 'boolean', label: 'Yes / No check-in' },
                  { id: 'count', label: 'Countable (e.g. pages)' }
                ] as const
              ).map((opt) => {
                const active = kind === opt.id
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setKind(opt.id)}
                    className="py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--bg-canvas)' : 'transparent',
                      color: active ? 'var(--text-primary)' : 'var(--text-secondary)'
                    }}
                  >
                    {opt.label}
                  </button>
                )
              })}
            </div>

            {kind === 'count' && (
              <div className="grid grid-cols-2 gap-2.5 mt-2.5">
                <div>
                  <label
                    className="block text-[11px] font-medium mb-1"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Daily Target (optional)
                  </label>
                  <input
                    type="number"
                    min={1}
                    step="any"
                    value={targetValue}
                    onChange={(e) => setTargetValue(e.target.value)}
                    placeholder="e.g. 20"
                    className="w-full px-3 py-1.5 rounded-lg text-xs tabular-nums outline-none"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      color: 'var(--text-primary)',
                      border: '1px solid var(--border-strong)'
                    }}
                  />
                </div>
                <div>
                  <label
                    className="block text-[11px] font-medium mb-1"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Unit
                  </label>
                  <input
                    type="text"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    placeholder="pages, mins, km..."
                    className="w-full px-3 py-1.5 rounded-lg text-xs outline-none"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      color: 'var(--text-primary)',
                      border: '1px solid var(--border-strong)'
                    }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        <div
          className="flex items-center justify-between px-5 py-3.5"
          style={{ borderTop: '1px solid var(--border-subtle)' }}
        >
          {mode === 'edit' && habit ? (
            <button
              type="button"
              onClick={() => {
                void deleteHabit(habit.id)
                onClose()
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
              style={{ color: 'var(--text-muted)' }}
            >
              <Trash2 size={13} />
              Delete
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer hover:bg-[var(--bg-hover)]"
              style={{ color: 'var(--text-secondary)' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!name.trim() || saving}
              className="px-4 py-1.5 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-40"
              style={{
                backgroundColor: 'var(--accent-coral)',
                color: 'var(--accent-coral-fg)'
              }}
            >
              {mode === 'edit' ? 'Save Changes' : 'Create Habit'}
            </button>
          </div>
        </div>
      </form>
    </div>
  )
}

function CountLogModal({
  target,
  onClose
}: {
  target: QuickLogTarget
  onClose: () => void
}): React.JSX.Element {
  const setHabitLog = useJotStore((s) => s.setHabitLog)
  const [valDraft, setValDraft] = useState<string>(
    target.currentValue > 0 ? String(target.currentValue) : ''
  )

  const quickIncrements =
    target.habit.target_value && target.habit.target_value >= 10
      ? [
          Math.round(target.habit.target_value * 0.25),
          Math.round(target.habit.target_value * 0.5),
          target.habit.target_value
        ]
      : [1, 5, 10]

  const commit = (val: number): void => {
    const safe = Number.isFinite(val) && val > 0 ? val : 0
    if (safe > 0) playPencilCheck()
    void setHabitLog(target.habit.id, target.dateKey, safe)
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.5)' }}
      onClick={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          commit(Number(valDraft))
        }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[330px] rounded-2xl p-5 space-y-4 animate-modal-in"
        style={{
          backgroundColor: 'var(--bg-sidebar)',
          border: '1px solid var(--border-strong)',
          boxShadow: 'var(--shadow-modal)'
        }}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span
                className="w-2.5 h-2.5 rounded-full"
                style={{ backgroundColor: target.habit.color }}
              />
              <h3
                className="font-display font-bold text-[15px]"
                style={{ color: 'var(--text-primary)' }}
              >
                {target.habit.name}
              </h3>
            </div>
            <div className="text-xs mt-0.5 tabular-nums" style={{ color: 'var(--text-muted)' }}>
              {target.dateKey}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg cursor-pointer hover:bg-[var(--bg-hover)]"
            style={{ color: 'var(--text-muted)' }}
          >
            <X size={15} />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="number"
            min={0}
            step="any"
            value={valDraft}
            onChange={(e) => setValDraft(e.target.value)}
            placeholder="0"
            autoFocus
            className="flex-1 px-3 py-2 rounded-xl text-[16px] font-bold tabular-nums outline-none"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-strong)'
            }}
          />
          {target.habit.unit && (
            <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              {target.habit.unit}
            </span>
          )}
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {quickIncrements.map((inc) => (
            <button
              key={inc}
              type="button"
              onClick={() => {
                const base = Number(valDraft) || 0
                setValDraft(String(base + inc))
              }}
              className="py-1.5 rounded-lg text-xs font-semibold tabular-nums cursor-pointer hover:bg-[var(--bg-active)]"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--text-primary)'
              }}
            >
              +{inc}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between pt-1">
          {target.currentValue > 0 ? (
            <button
              type="button"
              onClick={() => commit(0)}
              className="text-xs font-medium cursor-pointer hover:underline"
              style={{ color: 'var(--danger)' }}
            >
              Clear entry
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer hover:bg-[var(--bg-hover)]"
              style={{ color: 'var(--text-secondary)' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: target.habit.color,
                color: '#ffffff'
              }}
            >
              Save
            </button>
          </div>
        </div>
      </form>
    </div>
  )
}
