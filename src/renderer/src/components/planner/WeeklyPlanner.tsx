import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlignLeft,
  Calendar,
  CheckCircle2,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
  Inbox,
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
  formatHumanDate,
  formatTimeShort,
  formatWeekdayShort,
  getCalendarDays,
  getTaskSpanInfo,
  getTodayKey,
  isMultiDayTask,
  isTaskOverdue,
  minutesFromMidnight
} from '@renderer/utils/dateUtils'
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
  const notes = useJotStore((s) => s.notes)
  const selectedTaskId = useJotStore((s) => s.selectedTaskId)
  const selectTask = useJotStore((s) => s.selectTask)
  const updateTask = useJotStore((s) => s.updateTask)
  const toggleTaskStatus = useJotStore((s) => s.toggleTaskStatus)
  const showToast = useJotStore((s) => s.showToast)

  const todayKey = getTodayKey()
  const [weekAnchor, setWeekAnchor] = useState<string>(todayKey)
  const [backlogOpen, setBacklogOpen] = useState<boolean>(true)
  const [backlogTab, setBacklogTab] = useState<'inbox' | 'overdue'>('inbox')

  // Completed tasks collapsed by default per day column
  const [expandedDoneDays, setExpandedDoneDays] = useState<Record<string, boolean>>({})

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

  // Track which tasks have non-empty notes for Trello-style note indicator icon
  const taskIdsWithNotes = useMemo(() => {
    const set = new Set<string>()
    for (const n of notes) {
      if (n.kind === 'task' && n.task_id && n.content_md.trim().length > 0) {
        set.add(n.task_id)
      }
    }
    return set
  }, [notes])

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

  const toggleDayDoneExpanded = (dateKey: string): void => {
    setExpandedDoneDays((prev) => ({ ...prev, [dateKey]: !prev[dateKey] }))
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

  const backlogList = backlogTab === 'inbox' ? inboxTasks : overdueTasks

  return (
    <main
      className="flex-1 flex flex-col h-full min-w-0 overflow-hidden select-none"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    >
      {/* Top Planner Header */}
      <header
        className="flex items-center justify-between px-5 h-[58px] shrink-0"
        style={{
          backgroundColor: 'var(--bg-canvas)',
          borderBottom: '1px solid var(--border-subtle)'
        }}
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
              backgroundColor: 'var(--bg-popover)',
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
                backgroundColor: 'var(--bg-popover)',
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

      {/* Main Split: Pinned Backlog Dock + Horizontally Scrolling Trello Board */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Pinned Left Backlog Dock (always accessible while scrolling across Mon-Sun) */}
        {backlogOpen && (
          <aside
            data-planner-drop="inbox"
            className="w-[276px] shrink-0 flex flex-col h-full overflow-hidden transition-colors"
            style={{
              backgroundColor:
                dragState?.hoverTarget === 'inbox'
                  ? 'var(--accent-coral-soft)'
                  : 'var(--bg-sidebar)',
              borderRight: '1px solid var(--border-strong)'
            }}
          >
            <div className="px-3 pt-3 pb-2.5 shrink-0">
              <div
                className="grid grid-cols-2 p-1 rounded-xl"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                <button
                  type="button"
                  onClick={() => setBacklogTab('inbox')}
                  className="py-1.5 rounded-lg text-[12px] font-semibold cursor-pointer transition-all"
                  style={{
                    backgroundColor: backlogTab === 'inbox' ? 'var(--bg-popover)' : 'transparent',
                    color: backlogTab === 'inbox' ? 'var(--text-primary)' : 'var(--text-secondary)',
                    boxShadow: backlogTab === 'inbox' ? '0 1px 2px rgba(0, 0, 0, 0.08)' : 'none'
                  }}
                >
                  Inbox ({inboxTasks.length})
                </button>
                <button
                  type="button"
                  onClick={() => setBacklogTab('overdue')}
                  className="py-1.5 rounded-lg text-[12px] font-semibold cursor-pointer transition-all"
                  style={{
                    backgroundColor: backlogTab === 'overdue' ? 'var(--bg-popover)' : 'transparent',
                    color:
                      backlogTab === 'overdue' ? 'var(--text-primary)' : 'var(--text-secondary)',
                    boxShadow: backlogTab === 'overdue' ? '0 1px 2px rgba(0, 0, 0, 0.08)' : 'none'
                  }}
                >
                  Overdue ({overdueTasks.length})
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-3 pb-4 space-y-2">
              {backlogList.length === 0 ? (
                <div
                  className="px-4 py-10 text-center rounded-xl border border-dashed flex flex-col items-center gap-2"
                  style={{
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text-muted)'
                  }}
                >
                  <Inbox size={18} strokeWidth={1.6} />
                  <span className="text-[12px] leading-relaxed">
                    {backlogTab === 'inbox'
                      ? 'Inbox is empty. Drop cards here to unschedule.'
                      : 'No overdue tasks. All caught up.'}
                  </span>
                </div>
              ) : (
                backlogList.map((task) => (
                  <PlannerTaskCard
                    key={task.id}
                    task={task}
                    hasNotes={taskIdsWithNotes.has(task.id)}
                    showDueDate={backlogTab === 'overdue'}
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

        {/* Trello Board Canvas with Soft Theme Wash & Horizontally Scrolling Day Trays */}
        <div
          className="flex-1 overflow-x-auto overflow-y-hidden min-w-0"
          style={{
            background:
              'linear-gradient(135deg, color-mix(in srgb, var(--accent-coral) 8%, var(--bg-elevated)) 0%, color-mix(in srgb, var(--accent-coral) 3%, var(--bg-elevated)) 52%, color-mix(in srgb, var(--accent-coral) 10%, var(--bg-sidebar)) 100%)'
          }}
        >
          <div className="flex items-start gap-3.5 p-4 h-full w-max min-w-full">
            {weekDays.map((day, idx) => {
              const dateKey = weekDayKeys[idx]
              const isToday = dateKey === todayKey
              const isDropHover = dragState?.hoverTarget === dateKey
              const dayTasks = tasksByDay.get(dateKey) ?? []
              const openTasks = dayTasks.filter((t) => t.status === 'todo')
              const doneTasks = dayTasks.filter((t) => t.status === 'done')
              const dayExternal = externalByDay.get(dateKey) ?? []
              const showDone = Boolean(expandedDoneDays[dateKey])

              const plannedMinutes =
                openTasks.reduce((sum, t) => sum + (t.duration_min ?? 0), 0) +
                dayExternal.reduce((sum, t) => sum + (t.duration_min ?? 0), 0)

              const loadRatio = Math.min(1, plannedMinutes / DAILY_CAPACITY_MIN)
              const isOverloaded = plannedMinutes > 7.5 * 60
              const hasOpenItems = openTasks.length > 0 || dayExternal.length > 0

              return (
                <section
                  key={dateKey}
                  data-planner-drop={dateKey}
                  className="w-[276px] shrink-0 max-h-full flex flex-col rounded-2xl overflow-hidden transition-all duration-150"
                  style={{
                    backgroundColor: isDropHover
                      ? 'color-mix(in srgb, var(--accent-coral) 16%, var(--bg-sidebar))'
                      : 'color-mix(in srgb, var(--bg-sidebar) 86%, var(--bg-canvas))',
                    border: isDropHover
                      ? '1.5px solid var(--accent-coral)'
                      : '1px solid var(--border-subtle)',
                    boxShadow: isDropHover
                      ? '0 8px 24px rgba(0, 0, 0, 0.12)'
                      : '0 2px 10px rgba(0, 0, 0, 0.05)'
                  }}
                >
                  {/* Trello Tray Header */}
                  <div className="px-3.5 pt-3 pb-2.5 shrink-0">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="text-[11.5px] font-bold uppercase tracking-wider"
                          style={{
                            color: isToday ? 'var(--accent-coral)' : 'var(--text-secondary)'
                          }}
                        >
                          {formatWeekdayShort(day)}
                        </span>

                        <span className="relative inline-flex items-center justify-center w-[28px] h-[26px]">
                          <span
                            className="font-display font-bold text-[12.5px] tabular-nums relative z-10"
                            style={{
                              color: isToday ? 'var(--accent-coral)' : 'var(--text-primary)'
                            }}
                          >
                            {day.getDate()}
                          </span>
                          {isToday && (
                            <svg
                              aria-hidden="true"
                              viewBox="0 0 44 40"
                              className="pointer-events-none absolute inset-0 w-full h-full overflow-visible"
                            >
                              <path
                                d="M22 3 C 33.5 2.2, 41.5 9.8, 40.8 20.2 C 40.1 30.8, 31.8 37.6, 21.4 37 C 10.4 36.4, 2.8 29.5, 3.6 19.2 C 4.4 9.5, 13.4 2.8, 24.8 4.1"
                                fill="none"
                                stroke="var(--accent-coral)"
                                strokeWidth="2.1"
                                strokeLinecap="round"
                                opacity="0.92"
                              />
                            </svg>
                          )}
                        </span>
                      </div>

                      <span
                        className="text-[11px] font-semibold tabular-nums"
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

                    {/* Sleek Daily Capacity Meter */}
                    <div
                      className="w-full h-[3px] rounded-full overflow-hidden mt-2.5"
                      style={{ backgroundColor: 'var(--border-subtle)' }}
                    >
                      <div
                        className="h-full rounded-full transition-all duration-200"
                        style={{
                          width: `${loadRatio * 100}%`,
                          backgroundColor: isOverloaded ? 'var(--danger)' : 'var(--accent-coral)',
                          opacity: plannedMinutes > 0 ? 0.9 : 0
                        }}
                      />
                    </div>
                  </div>

                  {/* Tray Cards Stack (Hugs Content, Scrolls Vertically When Full) */}
                  <div className="flex-1 overflow-y-auto px-2.5 pb-2.5 space-y-2 min-h-0">
                    {/* External Google Calendar Events */}
                    {dayExternal.map((ev) => (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => selectTask(ev.id)}
                        className="w-full text-left px-3 py-2 rounded-xl transition-colors cursor-pointer hover:brightness-95"
                        style={{
                          backgroundColor: 'var(--block-gcal-bg)',
                          border: '1px dashed var(--block-gcal-border)'
                        }}
                      >
                        <div className="flex items-center gap-1.5 mb-1">
                          <Calendar size={10.5} style={{ color: 'var(--text-muted)' }} />
                          <span
                            className="text-[10px] font-semibold uppercase tracking-wider"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            Calendar
                          </span>
                        </div>
                        <div
                          className="text-[12.5px] font-semibold leading-snug"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {ev.title}
                        </div>
                        {ev.scheduled_start && (
                          <div
                            className="text-[11px] font-medium tabular-nums mt-1"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            {formatTimeShort(ev.scheduled_start)} ·{' '}
                            {formatDuration(ev.duration_min ?? 30)}
                          </div>
                        )}
                      </button>
                    ))}

                    {/* Open Task Cards */}
                    {openTasks.map((task) => (
                      <PlannerTaskCard
                        key={`${dateKey}-${task.id}`}
                        task={task}
                        dateKey={dateKey}
                        hasNotes={taskIdsWithNotes.has(task.id)}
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

                    {/* Quiet Drop Target When Day Has No Open Items */}
                    {!hasOpenItems && (
                      <div
                        className="rounded-xl border border-dashed px-3 py-5 text-center transition-colors"
                        style={{
                          borderColor: isDropHover ? 'var(--accent-coral)' : 'var(--border-strong)',
                          backgroundColor: isDropHover ? 'var(--accent-coral-soft)' : 'transparent',
                          color: isDropHover ? 'var(--accent-coral)' : 'var(--text-muted)'
                        }}
                      >
                        <span className="text-[11.5px] font-medium">
                          {isDropHover ? 'Drop to schedule here' : 'Drop tasks here'}
                        </span>
                      </div>
                    )}

                    {/* Collapsed Completed Section Toggle */}
                    {doneTasks.length > 0 && (
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => toggleDayDoneExpanded(dateKey)}
                          className="w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-[11.5px] font-medium cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <ChevronRight
                              size={12.5}
                              className={`transition-transform duration-150 ${
                                showDone ? 'rotate-90' : ''
                              }`}
                            />
                            <CheckCircle2 size={11.5} />
                            {doneTasks.length} completed
                          </span>
                        </button>

                        {showDone && (
                          <div className="mt-1.5 space-y-1.5">
                            {doneTasks.map((task) => (
                              <PlannerTaskCard
                                key={`${dateKey}-${task.id}`}
                                task={task}
                                dateKey={dateKey}
                                hasNotes={taskIdsWithNotes.has(task.id)}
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
                        )}
                      </div>
                    )}
                  </div>
                </section>
              )
            })}
          </div>
        </div>
      </div>

      {/* Floating Tilted Trello Card Drag Ghost */}
      {dragState && (
        <div
          className="fixed z-[70] pointer-events-none rounded-xl px-3 py-2.5 w-[256px] rotate-[1.5deg]"
          style={{
            left: dragState.pointerX + 12,
            top: dragState.pointerY - 18,
            backgroundColor: 'var(--bg-popover)',
            border: '1.5px solid var(--accent-coral)',
            boxShadow: 'var(--shadow-modal)'
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className="text-[13px] font-semibold truncate"
              style={{ color: 'var(--text-primary)' }}
            >
              {dragState.task.title}
            </span>
            {dragState.task.duration_min !== null && (
              <span
                className="text-[11px] font-semibold tabular-nums shrink-0 px-1.5 py-0.5 rounded-md"
                style={{
                  backgroundColor: 'var(--accent-coral-soft)',
                  color: 'var(--accent-coral)'
                }}
              >
                {formatDuration(dragState.task.duration_min)}
              </span>
            )}
          </div>
        </div>
      )}
    </main>
  )
}

interface PlannerTaskCardProps {
  task: Task
  dateKey?: string
  hasNotes: boolean
  showDueDate?: boolean
  isSelected: boolean
  isDragging: boolean
  onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => void
  onClick: () => void
  onToggleDone: () => void
}

function PlannerTaskCard({
  task,
  dateKey,
  hasNotes,
  showDueDate = false,
  isSelected,
  isDragging,
  onPointerDown,
  onClick,
  onToggleDone
}: PlannerTaskCardProps): React.JSX.Element {
  const projects = useJotStore((s) => s.projects)
  const isDone = task.status === 'done'
  const categoryMeta = task.category ? CATEGORY_META[task.category] : null
  const linkedProject = task.project_id
    ? (projects.find((p) => p.id === task.project_id) ?? null)
    : null
  const isMultiDay = isMultiDayTask(task)
  const spanInfo = dateKey ? getTaskSpanInfo(task, dateKey) : null
  const doneSubtasks = task.subtasks.filter((st) => st.done).length
  const totalSubtasks = task.subtasks.length

  const hasTopLabels = Boolean(linkedProject || categoryMeta || task.tag || isMultiDay)
  const hasFooter = Boolean(
    task.scheduled_start ||
    task.duration_min !== null ||
    (showDueDate && task.due_date) ||
    hasNotes ||
    totalSubtasks > 0 ||
    task.routine_id
  )

  return (
    <div
      onPointerDown={onPointerDown}
      onClick={onClick}
      className="group relative rounded-xl px-3 py-2.5 transition-all duration-150 cursor-grab active:cursor-grabbing hover:border-[var(--border-strong)] hover:-translate-y-[1px]"
      style={{
        backgroundColor: 'var(--bg-popover)',
        border: isSelected ? '1.5px solid var(--accent-coral)' : '1px solid var(--border-subtle)',
        boxShadow: isDone ? 'none' : '0 1px 2px rgba(0, 0, 0, 0.07), 0 1px 1px rgba(0, 0, 0, 0.03)',
        opacity: isDragging ? 0.35 : isDone ? 0.65 : 1
      }}
    >
      {/* Top Trello Colored Label Pills */}
      {hasTopLabels && (
        <div className="flex flex-wrap items-center gap-1.5 mb-2">
          {linkedProject && (
            <span
              className="inline-flex items-center px-2 py-[2px] rounded-[5px] text-[10.5px] font-bold tracking-[0.01em] max-w-[140px] truncate"
              style={{
                backgroundColor: linkedProject.color,
                color: '#ffffff'
              }}
            >
              {linkedProject.name}
            </span>
          )}

          {categoryMeta && (
            <span
              className="inline-flex items-center gap-1 px-2 py-[2px] rounded-[5px] text-[10.5px] font-semibold"
              style={{
                backgroundColor: `color-mix(in srgb, ${categoryMeta.color} 16%, transparent)`,
                color: categoryMeta.color
              }}
            >
              <span
                className="w-1.5 h-1.5 rounded-full shrink-0"
                style={{ backgroundColor: categoryMeta.color }}
              />
              {categoryMeta.shortLabel}
            </span>
          )}

          {isMultiDay && task.due_date && task.end_date && (
            <span
              title={formatDateSpan(task.due_date, task.end_date)}
              className="inline-flex items-center px-2 py-[2px] rounded-[5px] text-[10.5px] font-semibold tabular-nums"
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

          {task.tag && (
            <span
              className="inline-flex items-center px-1.5 py-[2px] rounded-[5px] text-[10.5px] font-medium max-w-[110px] truncate"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--text-secondary)'
              }}
            >
              #{task.tag}
            </span>
          )}
        </div>
      )}

      {/* Card Body: Checkbox + Crisp Title */}
      <div className="flex items-start gap-2.5">
        <div className="mt-[2px]">
          <TaskCheckbox checked={isDone} onToggle={onToggleDone} size="sm" />
        </div>
        <div className="flex-1 min-w-0 text-[13.5px] font-medium leading-[1.38] break-words">
          <HandDrawnStrike text={task.title} checked={isDone} />
        </div>
      </div>

      {/* Card Footer: Time / Duration on Left, Trello Utility Icons on Right */}
      {hasFooter && (
        <div className="flex items-center justify-between gap-2 mt-2.5 pl-[24px]">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            {showDueDate && task.due_date && (
              <span
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10.5px] font-semibold tabular-nums"
                style={{
                  backgroundColor: 'var(--danger-soft)',
                  color: 'var(--danger)'
                }}
              >
                <Calendar size={10} />
                {formatHumanDate(task.due_date)}
              </span>
            )}

            {task.scheduled_start && (
              <span
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10.5px] font-semibold tabular-nums"
                style={{
                  backgroundColor: 'var(--accent-coral-soft)',
                  color: 'var(--accent-coral)'
                }}
              >
                <Clock size={10} />
                {formatTimeShort(task.scheduled_start)}
              </span>
            )}

            {task.duration_min !== null && (
              <span
                className="inline-flex items-center text-[11px] font-medium tabular-nums"
                style={{ color: 'var(--text-muted)' }}
              >
                {formatDuration(task.duration_min)}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0" style={{ color: 'var(--text-muted)' }}>
            {hasNotes && (
              <span title="Has notes" className="inline-flex items-center">
                <AlignLeft size={11.5} />
              </span>
            )}

            {totalSubtasks > 0 && (
              <span
                title="Sub-tasks"
                className="inline-flex items-center gap-1 text-[10.5px] font-medium tabular-nums"
                style={{
                  color:
                    doneSubtasks === totalSubtasks ? 'var(--accent-coral)' : 'var(--text-muted)'
                }}
              >
                <CheckSquare size={11} />
                {doneSubtasks}/{totalSubtasks}
              </span>
            )}

            {task.routine_id && (
              <span title="Repeating routine" className="inline-flex items-center">
                <Repeat size={11} strokeWidth={2.1} />
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
