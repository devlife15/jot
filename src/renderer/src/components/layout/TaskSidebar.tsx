import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, ChevronDown, ChevronRight, Plus, RotateCcw } from 'lucide-react'
import { CATEGORY_META, type Task } from '@shared/types'
import { useJotStore } from '@renderer/store/useJotStore'
import {
  formatDateKey,
  formatDuration,
  formatHumanDate,
  getTodayKey
} from '@renderer/utils/dateUtils'
import { parseQuickTaskInput } from '@renderer/utils/taskParser'
import { TaskRow } from '@renderer/components/tasks/TaskRow'
import { DailyScratchpad } from '@renderer/components/notes/DailyScratchpad'

function isTaskOnDate(task: Task, dateKey: string): boolean {
  if (task.scheduled_start) {
    return formatDateKey(new Date(task.scheduled_start)) === dateKey
  }
  return task.due_date === dateKey
}

export function TaskSidebar(): React.JSX.Element {
  const activeNav = useJotStore((s) => s.activeNav)
  const anchorDate = useJotStore((s) => s.anchorDate)
  const tasks = useJotStore((s) => s.tasks)
  const createTask = useJotStore((s) => s.createTask)
  const rolloverOverdueTasks = useJotStore((s) => s.rolloverOverdueTasks)
  const quickAddFocusTick = useJotStore((s) => s.quickAddFocusTick)

  const [quickInput, setQuickInput] = useState('')
  const [showCompleted, setShowCompleted] = useState(true)
  const inputRef = useRef<HTMLInputElement>(null)

  const todayKey = getTodayKey()

  useEffect(() => {
    if (quickAddFocusTick > 0) {
      const raf = requestAnimationFrame(() => {
        inputRef.current?.focus()
        inputRef.current?.select()
      })
      return () => cancelAnimationFrame(raf)
    }
    return undefined
  }, [quickAddFocusTick])

  const parsedPreview = useMemo(() => {
    if (!quickInput.trim()) return null
    return parseQuickTaskInput(quickInput)
  }, [quickInput])

  const overdueTasks = useMemo(
    () =>
      tasks.filter(
        (t) =>
          t.status === 'todo' && t.due_date !== null && t.due_date < todayKey && !t.is_external_gcal
      ),
    [tasks, todayKey]
  )

  const { todoTasks, doneTasks, upcomingGroups } = useMemo(() => {
    const localTasks = tasks.filter((t) => !t.is_external_gcal)

    if (activeNav === 'inbox') {
      const inbox = localTasks.filter((t) => !t.due_date && !t.scheduled_start)
      return {
        todoTasks: inbox.filter((t) => t.status === 'todo'),
        doneTasks: inbox.filter((t) => t.status === 'done'),
        upcomingGroups: [] as Array<{ dateKey: string; items: Task[] }>
      }
    }

    if (activeNav === 'upcoming') {
      const upcoming = localTasks.filter((t) => {
        const effectiveDate = t.scheduled_start
          ? formatDateKey(new Date(t.scheduled_start))
          : t.due_date
        return effectiveDate !== null && effectiveDate >= todayKey
      })
      const grouped = new Map<string, Task[]>()
      for (const task of upcoming) {
        const dateKey = task.scheduled_start
          ? formatDateKey(new Date(task.scheduled_start))
          : (task.due_date as string)
        const list = grouped.get(dateKey) ?? []
        list.push(task)
        grouped.set(dateKey, list)
      }
      const sortedGroups = Array.from(grouped.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([dateKey, items]) => ({ dateKey, items }))
      return {
        todoTasks: upcoming.filter((t) => t.status === 'todo'),
        doneTasks: [],
        upcomingGroups: sortedGroups
      }
    }

    // Today view (uses anchorDate when viewing Today or a navigated date)
    const targetDate = anchorDate
    const dayTasks = localTasks.filter((t) => isTaskOnDate(t, targetDate))
    return {
      todoTasks: dayTasks.filter((t) => t.status === 'todo'),
      doneTasks: dayTasks.filter((t) => t.status === 'done'),
      upcomingGroups: [] as Array<{ dateKey: string; items: Task[] }>
    }
  }, [tasks, activeNav, anchorDate, todayKey])

  const handleQuickAddSubmit = (e: React.FormEvent): void => {
    e.preventDefault()
    if (!quickInput.trim()) return
    const parsed = parseQuickTaskInput(quickInput)
    void createTask({
      title: parsed.title,
      duration_min: parsed.duration_min,
      tag: parsed.tag,
      category: parsed.category,
      due_date: activeNav === 'inbox' ? null : anchorDate
    })
    setQuickInput('')
  }

  const headingTitle =
    activeNav === 'inbox'
      ? 'Inbox'
      : activeNav === 'upcoming'
        ? 'Upcoming'
        : formatHumanDate(anchorDate)

  const headingSubtitle =
    activeNav === 'inbox'
      ? 'Unscheduled & unsorted tasks'
      : activeNav === 'upcoming'
        ? 'Scheduled & due ahead'
        : new Date(`${anchorDate}T00:00:00`).toLocaleDateString('en-US', {
            weekday: 'long',
            month: 'short',
            day: 'numeric'
          })

  return (
    <aside
      className="flex flex-col h-full shrink-0 overflow-hidden"
      style={{
        width: 344,
        backgroundColor: 'var(--bg-sidebar)',
        borderRight: '1px solid var(--border-strong)'
      }}
    >
      {/* Pane Header */}
      <div className="px-4 pt-5 pb-3 shrink-0">
        <div className="flex items-baseline justify-between gap-2">
          <h1
            className="font-display font-extrabold text-[26px] tracking-[-0.03em] leading-tight"
            style={{ color: 'var(--text-primary)' }}
          >
            {headingTitle}
          </h1>
          <span
            className="text-xs font-medium px-2 py-0.5 rounded-full tabular-nums"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              color: 'var(--text-secondary)'
            }}
          >
            {todoTasks.length} open
          </span>
        </div>
        <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
          {headingSubtitle}
        </p>

        {/* Daily Rollover Banner */}
        {activeNav === 'today' && overdueTasks.length > 0 && (
          <div
            className="mt-3 px-3 py-2 rounded-xl flex items-center justify-between gap-2"
            style={{
              backgroundColor: 'var(--accent-coral-soft)',
              border: '1px solid var(--accent-coral-border)'
            }}
          >
            <div className="flex items-center gap-2 min-w-0">
              <RotateCcw size={13} style={{ color: 'var(--accent-coral)' }} className="shrink-0" />
              <span
                className="text-xs font-medium truncate"
                style={{ color: 'var(--text-primary)' }}
              >
                {overdueTasks.length} unfinished from earlier
              </span>
            </div>
            <button
              type="button"
              onClick={() => void rolloverOverdueTasks()}
              className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-1 rounded-lg shrink-0 cursor-pointer transition-opacity hover:opacity-90"
              style={{
                backgroundColor: 'var(--accent-coral)',
                color: 'var(--accent-coral-fg)'
              }}
            >
              Roll over
              <ArrowRight size={11} />
            </button>
          </div>
        )}

        {/* Quick Add Form */}
        <form onSubmit={handleQuickAddSubmit} className="mt-3">
          <div
            className="flex items-center gap-2 px-3 py-2 rounded-xl border border-[var(--border-strong)] transition-all focus-within:border-[var(--accent-coral)] focus-within:ring-2 focus-within:ring-[var(--accent-coral-soft)]"
            style={{
              backgroundColor: 'var(--bg-canvas)'
            }}
          >
            <Plus size={15} style={{ color: 'var(--accent-coral)' }} className="shrink-0" />
            <input
              id="jot-quick-add-input"
              ref={inputRef}
              type="text"
              value={quickInput}
              onChange={(e) => setQuickInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.currentTarget.blur()
                }
              }}
              placeholder="Add task... e.g. Write spec 45m #deep"
              className="flex-1 bg-transparent text-[13px] outline-none placeholder:text-[var(--text-muted)]"
              style={{ color: 'var(--text-primary)' }}
            />
            <kbd
              className="text-[10px] font-mono px-1.5 py-0.5 rounded shrink-0"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--text-muted)'
              }}
            >
              C
            </kbd>
          </div>

          {/* Live inline parsed pills */}
          {parsedPreview && (parsedPreview.tag || parsedPreview.duration_min !== 30) && (
            <div className="flex items-center gap-1.5 mt-1.5 px-1">
              <span
                className="text-[11px] font-medium px-1.5 py-0.5 rounded-md tabular-nums"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  color: 'var(--text-secondary)'
                }}
              >
                {formatDuration(parsedPreview.duration_min)}
              </span>
              {parsedPreview.tag && (
                <span
                  className="inline-flex items-center gap-1 text-[11px] font-medium px-1.5 py-0.5 rounded-md"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    color: 'var(--text-secondary)'
                  }}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ backgroundColor: CATEGORY_META[parsedPreview.category].color }}
                  />
                  #{parsedPreview.tag}
                </span>
              )}
            </div>
          )}
        </form>
      </div>

      {/* Task List Body */}
      <div className="flex-1 overflow-y-auto px-2 pb-3 space-y-0.5">
        {activeNav === 'upcoming' ? (
          upcomingGroups.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              No upcoming tasks scheduled yet.
            </div>
          ) : (
            <div className="space-y-4 px-1">
              {upcomingGroups.map((group) => (
                <div key={group.dateKey}>
                  <div className="flex items-center justify-between px-2 pb-1.5">
                    <span
                      className="font-display font-bold text-[13px] tracking-[-0.01em]"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {formatHumanDate(group.dateKey)}
                    </span>
                    <span
                      className="text-[11px] tabular-nums"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {group.dateKey}
                    </span>
                  </div>
                  <div className="space-y-0.5">
                    {group.items.map((task) => (
                      <TaskRow key={task.id} task={task} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )
        ) : (
          <>
            <div className="px-2 pb-1 pt-1 flex items-center justify-between">
              <h2
                className="font-display font-bold text-[15px] tracking-[-0.02em]"
                style={{ color: 'var(--text-primary)' }}
              >
                To-dos
              </h2>
            </div>

            {todoTasks.length === 0 ? (
              <div
                className="mx-2 my-2 px-4 py-6 rounded-xl text-center text-xs"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px dashed var(--border-subtle)',
                  color: 'var(--text-muted)'
                }}
              >
                All clear! Press <kbd className="font-mono">C</kbd> to capture a task.
              </div>
            ) : (
              todoTasks.map((task) => (
                <TaskRow key={task.id} task={task} showMoveToToday={activeNav === 'inbox'} />
              ))
            )}

            {/* Completed Section */}
            {doneTasks.length > 0 && (
              <div className="pt-3">
                <button
                  type="button"
                  onClick={() => setShowCompleted((v) => !v)}
                  className="flex items-center gap-1.5 px-2 py-1 text-xs font-semibold cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {showCompleted ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                  Completed ({doneTasks.length})
                </button>
                {showCompleted && (
                  <div className="mt-1 space-y-0.5">
                    {doneTasks.map((task) => (
                      <TaskRow key={task.id} task={task} />
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* Collapsible Daily Scratchpad (Bottom Split) */}
      {(activeNav === 'today' || activeNav === 'inbox') && <DailyScratchpad />}
    </aside>
  )
}
