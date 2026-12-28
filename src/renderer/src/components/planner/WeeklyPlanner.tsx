import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  GripVertical,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Repeat,
  Target,
  X
} from 'lucide-react'
import { CATEGORY_META, type Task } from '@shared/types'
import { useJotStore } from '@renderer/store/useJotStore'
import {
  addDaysToKey,
  createScheduledRange,
  diffDaysBetweenKeys,
  formatDateKey,
  formatDateSpan,
  formatDuration,
  formatTimeShort,
  formatWeekdayShort,
  getCalendarDays,
  getTaskSpanInfo,
  getTodayKey,
  isMultiDayTask,
  isTaskOverdue,
  minutesFromMidnight
} from '@renderer/utils/dateUtils'
import { parseQuickTaskInput } from '@renderer/utils/taskParser'
import { HandDrawnStrike, TaskCheckbox } from '@renderer/components/tasks/HandDrawnStrike'

interface WeeklyGoal {
  id: string
  title: string
  done: boolean
}

interface BoardDragState {
  task: Task
  pointerX: number
  pointerY: number
  hoverTarget: string | null // 'inbox' | 'YYYY-MM-DD'
}

const DAILY_CAPACITY_MIN = 8 * 60 // 8h workday visual reference

function getIsoWeekNumber(date: Date): number {
  const copy = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))
  const dayNum = copy.getUTCDay() || 7
  copy.setUTCDate(copy.getUTCDate() + 4 - dayNum)
  const yearStart = new Date(Date.UTC(copy.getUTCFullYear(), 0, 1))
  return Math.ceil(((copy.getTime() - yearStart.getTime()) / 86400000 + 1) / 7)
}

function formatWeekRangeHeading(days: Date[]): string {
  if (days.length === 0) return ''
  const first = days[0]
  const last = days[days.length - 1]
  const startMonth = first.toLocaleDateString('en-US', { month: 'short' })
  const endMonth = last.toLocaleDateString('en-US', { month: 'short' })
  if (startMonth === endMonth) {
    return `${startMonth} ${first.getDate()} – ${last.getDate()}`
  }
  return `${startMonth} ${first.getDate()} – ${endMonth} ${last.getDate()}`
}

function getEffectiveDate(task: Task): string | null {
  return task.scheduled_start ? formatDateKey(new Date(task.scheduled_start)) : task.due_date
}

export function WeeklyPlanner(): React.JSX.Element {
  const tasks = useJotStore((s) => s.tasks)
  const selectedTaskId = useJotStore((s) => s.selectedTaskId)
  const selectTask = useJotStore((s) => s.selectTask)
  const createTask = useJotStore((s) => s.createTask)
  const updateTask = useJotStore((s) => s.updateTask)
  const toggleTaskStatus = useJotStore((s) => s.toggleTaskStatus)
  const showToast = useJotStore((s) => s.showToast)

  const todayKey = getTodayKey()
  const [weekAnchor, setWeekAnchor] = useState<string>(todayKey)
  const [backlogOpen, setBacklogOpen] = useState<boolean>(true)
  const [backlogTab, setBacklogTab] = useState<'inbox' | 'overdue'>('inbox')

  // Inline quick-add per day column
  const [dayDrafts, setDayDrafts] = useState<Record<string, string>>({})

  // Weekly Focus / Intentions persisted in app_settings under weekly_goals:<mondayDate>
  const [goals, setGoals] = useState<WeeklyGoal[]>([])
  const [goalDraft, setGoalDraft] = useState('')
  const [addingGoal, setAddingGoal] = useState(false)

  // Custom pointer drag-and-drop state
  const [dragState, setDragState] = useState<BoardDragState | null>(null)
  const suppressClickRef = useRef(false)

  const weekDays = useMemo(() => getCalendarDays(weekAnchor, 'week'), [weekAnchor])
  const weekDayKeys = useMemo(() => weekDays.map(formatDateKey), [weekDays])
  const mondayKey = weekDayKeys[0]
  const weekNumber = useMemo(() => getIsoWeekNumber(weekDays[0]), [weekDays])

  // Load weekly goals when switching weeks
  useEffect(() => {
    let active = true
    const load = async (): Promise<void> => {
      const raw = await window.api.settings.getKey(`weekly_goals:${mondayKey}`)
      if (!active) return
      if (!raw) {
        setGoals([])
        return
      }
      try {
        const parsed = JSON.parse(raw) as WeeklyGoal[]
        setGoals(Array.isArray(parsed) ? parsed : [])
      } catch {
        setGoals([])
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [mondayKey])

  const persistGoals = useCallback(
    async (next: WeeklyGoal[]): Promise<void> => {
      setGoals(next)
      await window.api.settings.set(`weekly_goals:${mondayKey}`, JSON.stringify(next))
    },
    [mondayKey]
  )

  const handleAddGoal = (e: React.FormEvent): void => {
    e.preventDefault()
    const title = goalDraft.trim()
    if (!title) {
      setAddingGoal(false)
      return
    }
    const next = [...goals, { id: crypto.randomUUID(), title, done: false }]
    void persistGoals(next)
    setGoalDraft('')
    setAddingGoal(false)
  }

  const toggleGoal = (id: string): void => {
    const next = goals.map((g) => (g.id === id ? { ...g, done: !g.done } : g))
    void persistGoals(next)
  }

  const removeGoal = (id: string): void => {
    const next = goals.filter((g) => g.id !== id)
    void persistGoals(next)
  }

  // Categorize tasks for Backlog and the 7 week columns
  const { inboxTasks, overdueTasks, tasksByDay, externalByDay, weeklyTotalMin } = useMemo(() => {
    const inbox: Task[] = []
    const overdue: Task[] = []
    const byDay = new Map<string, Task[]>()
    const extDay = new Map<string, Task[]>()
    const weekSet = new Set(weekDayKeys)
    let totalWeekMinutes = 0

    for (const key of weekDayKeys) {
      byDay.set(key, [])
      extDay.set(key, [])
    }

    for (const task of tasks) {
      const effDate = getEffectiveDate(task)

      if (task.is_external_gcal) {
        if (effDate && weekSet.has(effDate)) {
          extDay.get(effDate)?.push(task)
          totalWeekMinutes += task.duration_min ?? 0
        }
        continue
      }

      if (!effDate) {
        if (task.status === 'todo') inbox.push(task)
        continue
      }

      if (isTaskOverdue(task, todayKey)) {
        overdue.push(task)
      }

      if (isMultiDayTask(task)) {
        const start = task.due_date as string
        const end = task.end_date as string
        let matchedAny = false
        for (const key of weekDayKeys) {
          if (key >= start && key <= end) {
            byDay.get(key)?.push(task)
            matchedAny = true
          }
        }
        if (matchedAny && task.status === 'todo') {
          totalWeekMinutes += task.duration_min ?? 0
        }
      } else if (weekSet.has(effDate)) {
        byDay.get(effDate)?.push(task)
        if (task.status === 'todo') {
          totalWeekMinutes += task.duration_min ?? 0
        }
      }
    }

    // Sort each day: open tasks first (scheduled first, then created), done tasks at bottom
    for (const key of weekDayKeys) {
      byDay.get(key)?.sort((a, b) => {
        if (a.status !== b.status) return a.status === 'done' ? 1 : -1
        if (a.scheduled_start && b.scheduled_start) {
          return a.scheduled_start.localeCompare(b.scheduled_start)
        }
        if (a.scheduled_start) return -1
        if (b.scheduled_start) return 1
        return b.created_at.localeCompare(a.created_at)
      })
      extDay
        .get(key)
        ?.sort((a, b) => (a.scheduled_start ?? '').localeCompare(b.scheduled_start ?? ''))
    }

    overdue.sort((a, b) => (getEffectiveDate(b) ?? '').localeCompare(getEffectiveDate(a) ?? ''))

    return {
      inboxTasks: inbox,
      overdueTasks: overdue,
      tasksByDay: byDay,
      externalByDay: extDay,
      weeklyTotalMin: totalWeekMinutes
    }
  }, [tasks, weekDayKeys, todayKey])

  const findDropTargetAtPoint = (clientX: number, clientY: number): string | null => {
    const els = document.elementsFromPoint(clientX, clientY)
    for (const el of els) {
      const dropEl = (el as HTMLElement).closest?.('[data-planner-drop]') as HTMLElement | null
      if (dropEl?.dataset.plannerDrop) {
        return dropEl.dataset.plannerDrop
      }
    }
    return null
  }

  const handleDropTask = useCallback(
    (task: Task, target: string): void => {
      if (target === 'inbox') {
        if (!task.due_date && !task.scheduled_start) return
        void updateTask({
          id: task.id,
          due_date: null,
          end_date: null,
          scheduled_start: null,
          scheduled_end: null
        })
        showToast('Moved back to Inbox')
        return
      }

      // Target is a YYYY-MM-DD day column
      const currentDate = getEffectiveDate(task)
      if (currentDate === target) return

      if (task.scheduled_start) {
        const startMin = minutesFromMidnight(task.scheduled_start)
        const range = createScheduledRange(target, startMin, task.duration_min ?? 30)
        void updateTask({
          id: task.id,
          due_date: target,
          end_date: null,
          ...range
        })
      } else if (isMultiDayTask(task) && task.due_date && task.end_date) {
        const spanDays = diffDaysBetweenKeys(task.due_date, task.end_date)
        void updateTask({
          id: task.id,
          due_date: target,
          end_date: addDaysToKey(target, spanDays)
        })
      } else {
        void updateTask({
          id: task.id,
          due_date: target
        })
      }
    },
    [updateTask, showToast]
  )

  const beginCardDrag = (task: Task, e: React.PointerEvent<HTMLDivElement>): void => {
    if (e.button !== 0 || task.is_external_gcal) return
    const targetEl = e.target as HTMLElement
    if (targetEl.closest('button')) return

    const startX = e.clientX
    const startY = e.clientY
    let dragging = false
    let latestTarget: string | null = null

    const onMove = (moveEvent: PointerEvent): void => {
      if (!dragging && Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY) > 6) {
        dragging = true
        suppressClickRef.current = true
        document.body.classList.add('jot-dragging')
      }
      if (!dragging) return

      latestTarget = findDropTargetAtPoint(moveEvent.clientX, moveEvent.clientY)
      setDragState({
        task,
        pointerX: moveEvent.clientX,
        pointerY: moveEvent.clientY,
        hoverTarget: latestTarget
      })
    }

    const onUp = (): void => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      document.body.classList.remove('jot-dragging')

      if (dragging && latestTarget) {
        handleDropTask(task, latestTarget)
      }
      setDragState(null)
      if (dragging) {
        setTimeout(() => {
          suppressClickRef.current = false
        }, 40)
      }
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  const handleDayQuickAdd = (dateKey: string, e: React.FormEvent): void => {
    e.preventDefault()
    const raw = (dayDrafts[dateKey] ?? '').trim()
    if (!raw) return
    const parsed = parseQuickTaskInput(raw)
    void createTask({
      title: parsed.title,
      duration_min: parsed.duration_min,
      tag: parsed.tag,
      category: parsed.category,
      due_date: dateKey
    })
    setDayDrafts((prev) => ({ ...prev, [dateKey]: '' }))
  }

  const backlogList = backlogTab === 'inbox' ? inboxTasks : overdueTasks

  return (
    <main
      className="flex-1 flex flex-col h-full min-w-0 overflow-hidden select-none"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    >
      {/* Top Planner Header */}
      <header
        className="flex items-center justify-between px-5 h-[58px] shrink-0"
        style={{ borderBottom: '1px solid var(--border-subtle)' }}
      >
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setBacklogOpen((v) => !v)}
            title={backlogOpen ? 'Hide Backlog tray' : 'Show Backlog tray'}
            className="w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer hover:bg-[var(--bg-hover)]"
            style={{ color: 'var(--text-secondary)' }}
          >
            {backlogOpen ? <PanelLeftClose size={17} /> : <PanelLeftOpen size={17} />}
          </button>

          <div className="flex items-baseline gap-2.5 min-w-0">
            <h1
              className="font-display font-bold text-[22px] tracking-[-0.03em] truncate"
              style={{ color: 'var(--text-primary)' }}
            >
              {formatWeekRangeHeading(weekDays)}
            </h1>
            <span
              className="text-xs font-medium tabular-nums shrink-0"
              style={{ color: 'var(--text-muted)' }}
            >
              W{weekNumber} · {weekDays[0].getFullYear()}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span
            className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium tabular-nums px-2.5 py-1 rounded-lg"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              color: 'var(--text-secondary)'
            }}
          >
            <Clock size={12} />
            {formatDuration(weeklyTotalMin)} planned
          </span>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setWeekAnchor((a) => addDaysToKey(a, -7))}
              title="Previous week"
              className="w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer hover:bg-[var(--bg-hover)]"
              style={{ color: 'var(--text-secondary)' }}
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              onClick={() => setWeekAnchor(todayKey)}
              className="px-2.5 h-7 rounded-lg text-xs font-semibold transition-colors cursor-pointer hover:bg-[var(--bg-hover)]"
              style={{
                color: 'var(--text-primary)',
                border: '1px solid var(--border-strong)'
              }}
            >
              This Week
            </button>
            <button
              type="button"
              onClick={() => setWeekAnchor((a) => addDaysToKey(a, 7))}
              title="Next week"
              className="w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer hover:bg-[var(--bg-hover)]"
              style={{ color: 'var(--text-secondary)' }}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </header>

      {/* Weekly Focus / Intentions Strip */}
      <div
        className="flex flex-wrap items-center gap-2 px-5 py-2.5 shrink-0"
        style={{
          backgroundColor: 'var(--bg-sidebar)',
          borderBottom: '1px solid var(--border-subtle)'
        }}
      >
        <span
          className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider mr-1 shrink-0"
          style={{ color: 'var(--text-muted)' }}
        >
          <Target size={12} style={{ color: 'var(--accent-coral)' }} />
          Weekly Focus
        </span>

        {goals.map((g) => (
          <div
            key={g.id}
            className="group inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              border: '1px solid var(--border-subtle)'
            }}
          >
            <TaskCheckbox checked={g.done} onToggle={() => toggleGoal(g.id)} size="sm" />
            <span
              className="font-medium max-w-[220px] truncate"
              style={{
                color: g.done ? 'var(--text-muted)' : 'var(--text-primary)',
                textDecoration: g.done ? 'line-through' : 'none',
                textDecorationColor: 'var(--accent-coral)'
              }}
            >
              {g.title}
            </span>
            <button
              type="button"
              onClick={() => removeGoal(g.id)}
              className="opacity-0 group-hover:opacity-100 cursor-pointer hover:text-[var(--danger)] transition-opacity"
              style={{ color: 'var(--text-muted)' }}
            >
              <X size={11} />
            </button>
          </div>
        ))}

        {addingGoal ? (
          <form onSubmit={handleAddGoal} className="inline-flex items-center">
            <input
              type="text"
              autoFocus
              value={goalDraft}
              onChange={(e) => setGoalDraft(e.target.value)}
              onBlur={() => {
                if (!goalDraft.trim()) setAddingGoal(false)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setGoalDraft('')
                  setAddingGoal(false)
                }
              }}
              placeholder="e.g. Ship v1 installer..."
              className="px-2.5 py-1 rounded-lg text-xs outline-none w-48 placeholder:text-[var(--text-muted)]"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--text-primary)',
                border: '1px solid var(--accent-coral)'
              }}
            />
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setAddingGoal(true)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
            style={{ color: 'var(--text-muted)' }}
          >
            <Plus size={12} />
            Add intention
          </button>
        )}
      </div>

      {/* Main Split: Collapsible Backlog Tray + 7-Column Mon-Sun Board */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Backlog Tray (Inbox / Overdue) */}
        {backlogOpen && (
          <aside
            data-planner-drop="inbox"
            className="w-[264px] shrink-0 flex flex-col h-full overflow-hidden transition-colors"
            style={{
              backgroundColor:
                dragState?.hoverTarget === 'inbox'
                  ? 'var(--accent-coral-soft)'
                  : 'var(--bg-sidebar)',
              borderRight: '1px solid var(--border-strong)'
            }}
          >
            <div className="p-3 shrink-0">
              <div
                className="grid grid-cols-2 p-0.5 rounded-lg"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                <button
                  type="button"
                  onClick={() => setBacklogTab('inbox')}
                  className="py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors"
                  style={{
                    backgroundColor: backlogTab === 'inbox' ? 'var(--bg-canvas)' : 'transparent',
                    color: backlogTab === 'inbox' ? 'var(--text-primary)' : 'var(--text-secondary)'
                  }}
                >
                  Inbox ({inboxTasks.length})
                </button>
                <button
                  type="button"
                  onClick={() => setBacklogTab('overdue')}
                  className="py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors"
                  style={{
                    backgroundColor: backlogTab === 'overdue' ? 'var(--bg-canvas)' : 'transparent',
                    color:
                      backlogTab === 'overdue' ? 'var(--text-primary)' : 'var(--text-secondary)'
                  }}
                >
                  Overdue ({overdueTasks.length})
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-2.5 pb-4 space-y-1.5">
              {backlogList.length === 0 ? (
                <div
                  className="px-3 py-8 text-center text-xs rounded-xl"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {backlogTab === 'inbox'
                    ? 'Inbox is empty. Drop tasks here to unschedule.'
                    : 'No overdue tasks. All caught up.'}
                </div>
              ) : (
                backlogList.map((task) => (
                  <PlannerTaskCard
                    key={task.id}
                    task={task}
                    isSelected={selectedTaskId === task.id}
                    isDragging={dragState?.task.id === task.id}
                    onPointerDown={(e) => beginCardDrag(task, e)}
                    onClick={() => {
                      if (suppressClickRef.current) return
                      selectTask(task.id)
                    }}
                    onToggleDone={() => void toggleTaskStatus(task.id)}
                  />
                ))
              )}
            </div>
          </aside>
        )}

        {/* 7-Column Mon -> Sun Horizontal Board */}
        <div className="flex-1 overflow-x-auto overflow-y-hidden flex min-w-0">
          <div className="flex flex-1 min-w-[1120px] h-full">
            {weekDays.map((day, idx) => {
              const dateKey = weekDayKeys[idx]
              const isToday = dateKey === todayKey
              const isDropHover = dragState?.hoverTarget === dateKey
              const dayTasks = tasksByDay.get(dateKey) ?? []
              const dayExternal = externalByDay.get(dateKey) ?? []

              const plannedMinutes =
                dayTasks
                  .filter((t) => t.status === 'todo')
                  .reduce((sum, t) => sum + (t.duration_min ?? 0), 0) +
                dayExternal.reduce((sum, t) => sum + (t.duration_min ?? 0), 0)

              const loadRatio = Math.min(1, plannedMinutes / DAILY_CAPACITY_MIN)
              const isOverloaded = plannedMinutes > 7.5 * 60

              return (
                <section
                  key={dateKey}
                  data-planner-drop={dateKey}
                  className="flex-1 min-w-[160px] flex flex-col h-full transition-colors"
                  style={{
                    borderRight:
                      idx === weekDays.length - 1 ? 'none' : '1px solid var(--border-subtle)',
                    backgroundColor: isDropHover
                      ? 'var(--accent-coral-soft)'
                      : isToday
                        ? 'var(--accent-coral-tint)'
                        : 'transparent'
                  }}
                >
                  {/* Day Column Header */}
                  <div
                    className="px-3 pt-3 pb-2.5 shrink-0"
                    style={{ borderBottom: '1px solid var(--border-subtle)' }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="text-[11px] font-semibold uppercase tracking-wider"
                          style={{
                            color: isToday ? 'var(--accent-coral)' : 'var(--text-secondary)'
                          }}
                        >
                          {formatWeekdayShort(day)}
                        </span>
                        <span className="relative inline-flex items-center justify-center w-6 h-6">
                          <span
                            className="font-display font-bold text-[14px] tabular-nums relative z-10"
                            style={{
                              color: isToday ? 'var(--accent-coral)' : 'var(--text-primary)'
                            }}
                          >
                            {day.getDate()}
                          </span>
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
                                strokeWidth="1.6"
                                strokeLinecap="round"
                              />
                            </svg>
                          )}
                        </span>
                      </div>

                      <span
                        className="text-[11px] font-medium tabular-nums"
                        style={{
                          color: isOverloaded
                            ? 'var(--danger)'
                            : plannedMinutes > 0
                              ? 'var(--text-secondary)'
                              : 'var(--text-muted)'
                        }}
                      >
                        {plannedMinutes > 0 ? formatDuration(plannedMinutes) : '0m'}
                      </span>
                    </div>

                    {/* Subtle Daily Workload Capacity Bar */}
                    <div
                      className="w-full h-[3px] rounded-full overflow-hidden mt-2"
                      style={{ backgroundColor: 'var(--border-subtle)' }}
                    >
                      <div
                        className="h-full rounded-full transition-all duration-200"
                        style={{
                          width: `${loadRatio * 100}%`,
                          backgroundColor: isOverloaded ? 'var(--danger)' : 'var(--accent-coral)',
                          opacity: plannedMinutes > 0 ? 0.85 : 0
                        }}
                      />
                    </div>
                  </div>

                  {/* Column Cards List */}
                  <div className="flex-1 overflow-y-auto px-2 py-2.5 space-y-1.5">
                    {/* External Google Calendar Events */}
                    {dayExternal.map((ev) => (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => selectTask(ev.id)}
                        className="w-full text-left px-2.5 py-2 rounded-lg transition-colors cursor-pointer hover:bg-[var(--bg-hover)]"
                        style={{
                          backgroundColor: 'var(--block-gcal-bg)',
                          border: '1px dashed var(--block-gcal-border)'
                        }}
                      >
                        <div
                          className="text-[12px] font-medium truncate"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {ev.title}
                        </div>
                        {ev.scheduled_start && (
                          <div
                            className="text-[10.5px] tabular-nums mt-0.5"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            {formatTimeShort(ev.scheduled_start)} ·{' '}
                            {formatDuration(ev.duration_min ?? 30)}
                          </div>
                        )}
                      </button>
                    ))}

                    {/* Local Task Cards */}
                    {dayTasks.map((task) => (
                      <PlannerTaskCard
                        key={`${dateKey}-${task.id}`}
                        task={task}
                        dateKey={dateKey}
                        isSelected={selectedTaskId === task.id}
                        isDragging={dragState?.task.id === task.id}
                        onPointerDown={(e) => beginCardDrag(task, e)}
                        onClick={() => {
                          if (suppressClickRef.current) return
                          selectTask(task.id)
                        }}
                        onToggleDone={() => void toggleTaskStatus(task.id)}
                      />
                    ))}
                  </div>

                  {/* Inline Quick-Add at Bottom of Day Column */}
                  <form
                    onSubmit={(e) => handleDayQuickAdd(dateKey, e)}
                    className="px-2 py-2 shrink-0"
                    style={{ borderTop: '1px solid var(--border-subtle)' }}
                  >
                    <div
                      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-transparent focus-within:border-[var(--accent-coral)] transition-colors"
                      style={{ backgroundColor: 'var(--bg-sidebar)' }}
                    >
                      <Plus size={12} style={{ color: 'var(--text-muted)' }} className="shrink-0" />
                      <input
                        type="text"
                        value={dayDrafts[dateKey] ?? ''}
                        onChange={(e) =>
                          setDayDrafts((prev) => ({ ...prev, [dateKey]: e.target.value }))
                        }
                        placeholder="Add task..."
                        className="flex-1 min-w-0 bg-transparent text-xs outline-none placeholder:text-[var(--text-muted)]"
                        style={{ color: 'var(--text-primary)' }}
                      />
                    </div>
                  </form>
                </section>
              )
            })}
          </div>
        </div>
      </div>

      {/* Floating Pointer Drag Ghost */}
      {dragState && (
        <div
          className="fixed z-[70] pointer-events-none rounded-xl px-3 py-2 w-[220px] flex items-center justify-between gap-2"
          style={{
            left: dragState.pointerX + 12,
            top: dragState.pointerY - 16,
            backgroundColor: 'var(--bg-elevated)',
            border: '1px solid var(--accent-coral)',
            boxShadow: 'var(--shadow-ghost)'
          }}
        >
          <span className="text-xs font-medium truncate" style={{ color: 'var(--text-primary)' }}>
            {dragState.task.title}
          </span>
          {dragState.task.duration_min !== null && (
            <span
              className="text-[11px] font-medium tabular-nums shrink-0"
              style={{ color: 'var(--text-secondary)' }}
            >
              {formatDuration(dragState.task.duration_min)}
            </span>
          )}
        </div>
      )}
    </main>
  )
}

interface PlannerTaskCardProps {
  task: Task
  dateKey?: string
  isSelected: boolean
  isDragging: boolean
  onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => void
  onClick: () => void
  onToggleDone: () => void
}

function PlannerTaskCard({
  task,
  dateKey,
  isSelected,
  isDragging,
  onPointerDown,
  onClick,
  onToggleDone
}: PlannerTaskCardProps): React.JSX.Element {
  const projects = useJotStore((s) => s.projects)
  const isDone = task.status === 'done'
  const categoryColor = task.category
    ? (CATEGORY_META[task.category]?.color ?? 'var(--text-muted)')
    : null
  const linkedProject = task.project_id
    ? (projects.find((p) => p.id === task.project_id) ?? null)
    : null
  const isMultiDay = isMultiDayTask(task)
  const spanInfo = dateKey ? getTaskSpanInfo(task, dateKey) : null
  const hasMeta = Boolean(
    task.duration_min ||
    task.tag ||
    task.category ||
    linkedProject ||
    isMultiDay ||
    task.scheduled_start ||
    task.routine_id
  )

  return (
    <div
      onPointerDown={onPointerDown}
      onClick={onClick}
      className="group relative rounded-xl px-2.5 py-2 transition-colors cursor-grab active:cursor-grabbing"
      style={{
        backgroundColor: isSelected ? 'var(--bg-elevated)' : 'var(--bg-sidebar)',
        border: isSelected ? '1px solid var(--accent-coral)' : '1px solid var(--border-subtle)',
        opacity: isDragging ? 0.35 : isDone ? 0.65 : 1
      }}
    >
      <div className="flex items-start gap-2">
        <div className="mt-[2px]">
          <TaskCheckbox checked={isDone} onToggle={onToggleDone} size="sm" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[12.5px] font-medium leading-snug">
            <HandDrawnStrike text={task.title} checked={isDone} />
          </div>

          {hasMeta && (
            <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
              {task.duration_min !== null && (
                <span
                  className="text-[10.5px] font-medium tabular-nums"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {formatDuration(task.duration_min)}
                </span>
              )}

              {(task.tag || task.category) && (
                <span
                  className="inline-flex items-center gap-1 text-[10.5px]"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {categoryColor && (
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: categoryColor }}
                    />
                  )}
                  {task.tag ? `#${task.tag}` : CATEGORY_META[task.category!].shortLabel}
                </span>
              )}

              {linkedProject && (
                <span
                  className="inline-flex items-center gap-1 text-[10.5px] max-w-[110px]"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: linkedProject.color }}
                  />
                  <span className="truncate">{linkedProject.name}</span>
                </span>
              )}

              {isMultiDay && task.due_date && task.end_date && (
                <span
                  title={formatDateSpan(task.due_date, task.end_date)}
                  className="text-[10px] font-semibold tabular-nums px-1.5 py-0.25 rounded"
                  style={{
                    backgroundColor: 'var(--accent-coral-soft)',
                    color: 'var(--accent-coral)'
                  }}
                >
                  {spanInfo
                    ? `Day ${spanInfo.dayIndex}/${spanInfo.totalDays}`
                    : formatDateSpan(task.due_date, task.end_date)}
                </span>
              )}

              {task.scheduled_start && (
                <span
                  className="text-[10.5px] font-medium tabular-nums px-1 py-0.25 rounded"
                  style={{
                    backgroundColor: 'var(--accent-coral-soft)',
                    color: 'var(--accent-coral)'
                  }}
                >
                  {formatTimeShort(task.scheduled_start)}
                </span>
              )}

              {task.routine_id && (
                <span title="Repeating routine" style={{ color: 'var(--text-muted)' }}>
                  <Repeat size={10} strokeWidth={2.1} />
                </span>
              )}
            </div>
          )}
        </div>

        <span
          className="opacity-0 group-hover:opacity-60 transition-opacity shrink-0 mt-0.5"
          style={{ color: 'var(--text-muted)' }}
        >
          <GripVertical size={12} />
        </span>
      </div>
    </div>
  )
}
