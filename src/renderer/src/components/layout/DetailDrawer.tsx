import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  Calendar,
  CalendarOff,
  Check,
  Clock,
  FolderKanban,
  Hash,
  Loader2,
  Pause,
  Play,
  Plus,
  Repeat,
  Trash2,
  X
} from 'lucide-react'
import {
  CATEGORY_META,
  type RecurrenceType,
  type Subtask,
  type Task,
  type TaskCategory
} from '@shared/types'
import { formatRecurrenceSummary, getDayOfWeekFromKey, parseDateKeyParts } from '@shared/recurrence'
import { useJotStore } from '@renderer/store/useJotStore'
import {
  addDaysToKey,
  createScheduledRange,
  formatDateKey,
  formatDuration,
  formatHumanDate,
  formatTimeInputValue,
  formatTimeShort,
  getTodayKey,
  minutesFromMidnight
} from '@renderer/utils/dateUtils'
import { TaskCheckbox } from '@renderer/components/tasks/HandDrawnStrike'
import { MarkdownEditor } from '@renderer/components/notes/MarkdownEditor'

const DURATION_PRESETS = [15, 30, 45, 60, 90, 120]
const CATEGORIES: TaskCategory[] = ['mint', 'lavender', 'sky', 'amber', 'rose']

type ActivePopover = 'date' | 'time' | 'category' | 'project' | 'repeat' | null

export function DetailDrawer(): React.JSX.Element | null {
  const selectedTaskId = useJotStore((s) => s.selectedTaskId)
  const tasks = useJotStore((s) => s.tasks)
  const task = tasks.find((t) => t.id === selectedTaskId) ?? null
  if (!task) return null
  return <DetailDrawerContent key={task.id} task={task} />
}

function DetailDrawerContent({ task }: { task: Task }): React.JSX.Element {
  const notes = useJotStore((s) => s.notes)
  const projects = useJotStore((s) => s.projects)
  const routines = useJotStore((s) => s.routines)
  const selectTask = useJotStore((s) => s.selectTask)
  const selectProject = useJotStore((s) => s.selectProject)
  const setActiveNav = useJotStore((s) => s.setActiveNav)
  const updateTask = useJotStore((s) => s.updateTask)
  const toggleTaskStatus = useJotStore((s) => s.toggleTaskStatus)
  const deleteTask = useJotStore((s) => s.deleteTask)
  const upsertNote = useJotStore((s) => s.upsertNote)
  const deleteNote = useJotStore((s) => s.deleteNote)
  const startFocus = useJotStore((s) => s.startFocus)
  const createRoutine = useJotStore((s) => s.createRoutine)
  const toggleRoutineActive = useJotStore((s) => s.toggleRoutineActive)

  const taskNote = notes.find((n) => n.kind === 'task' && n.task_id === task.id) ?? null
  const linkedProject = task.project_id
    ? (projects.find((p) => p.id === task.project_id) ?? null)
    : null
  const linkedRoutine = task.routine_id
    ? (routines.find((r) => r.id === task.routine_id) ?? null)
    : null

  const [titleDraft, setTitleDraft] = useState(task.title)
  const [tagDraft, setTagDraft] = useState(task.tag ?? '')
  const [editingTag, setEditingTag] = useState(false)
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('')
  const [noteDirty, setNoteDirty] = useState(false)
  const [openPopover, setOpenPopover] = useState<ActivePopover>(null)

  const pillRowRef = useRef<HTMLDivElement>(null)
  const tagInputRef = useRef<HTMLInputElement>(null)
  const titleRef = useRef<HTMLTextAreaElement>(null)

  useLayoutEffect(() => {
    const el = titleRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [titleDraft])

  // Close inline popovers when clicking outside pill strip
  useEffect(() => {
    if (!openPopover) return
    const onPointerDown = (e: PointerEvent): void => {
      if (pillRowRef.current && !pillRowRef.current.contains(e.target as Node)) {
        setOpenPopover(null)
      }
    }
    window.addEventListener('pointerdown', onPointerDown)
    return () => window.removeEventListener('pointerdown', onPointerDown)
  }, [openPopover])

  useEffect(() => {
    if (editingTag) {
      tagInputRef.current?.focus()
    }
  }, [editingTag])

  const isDone = task.status === 'done'
  const todayKey = getTodayKey()
  const scheduledTimeValue = task.scheduled_start ? formatTimeInputValue(task.scheduled_start) : ''
  const categoryMeta = task.category ? CATEGORY_META[task.category] : null

  const commitTitle = (): void => {
    const trimmed = titleDraft.trim()
    if (trimmed && trimmed !== task.title) {
      void updateTask({ id: task.id, title: trimmed })
    } else {
      setTitleDraft(task.title)
    }
  }

  const commitTag = (): void => {
    const cleaned = tagDraft.trim().replace(/^#/, '') || null
    if (cleaned !== task.tag) {
      void updateTask({ id: task.id, tag: cleaned })
    }
    setEditingTag(false)
  }

  const handleDurationChange = (minutes: number): void => {
    if (task.scheduled_start) {
      const dateKey = formatDateKey(new Date(task.scheduled_start))
      const startMin = minutesFromMidnight(task.scheduled_start)
      const range = createScheduledRange(dateKey, startMin, minutes)
      void updateTask({ id: task.id, ...range })
    } else {
      void updateTask({ id: task.id, duration_min: minutes })
    }
  }

  const handleScheduleTimeChange = (timeStr: string): void => {
    if (!timeStr) return
    const [hh, mm] = timeStr.split(':').map(Number)
    if (Number.isNaN(hh) || Number.isNaN(mm)) return
    const dateKey = task.due_date ?? todayKey
    const range = createScheduledRange(dateKey, hh * 60 + mm, task.duration_min ?? 30)
    void updateTask({
      id: task.id,
      due_date: dateKey,
      ...range
    })
  }

  const handleUnschedule = (): void => {
    void updateTask({
      id: task.id,
      scheduled_start: null,
      scheduled_end: null
    })
    setOpenPopover(null)
  }

  const handleDueDateChange = (dateStr: string | null): void => {
    const nextDate = dateStr || null
    if (nextDate && task.scheduled_start) {
      const startMin = minutesFromMidnight(task.scheduled_start)
      const range = createScheduledRange(nextDate, startMin, task.duration_min ?? 30)
      void updateTask({ id: task.id, due_date: nextDate, ...range })
    } else {
      void updateTask({ id: task.id, due_date: nextDate })
    }
    setOpenPopover(null)
  }

  const handleAddSubtask = (e: React.FormEvent): void => {
    e.preventDefault()
    const title = newSubtaskTitle.trim()
    if (!title) return
    const next: Subtask[] = [...task.subtasks, { id: crypto.randomUUID(), title, done: false }]
    void updateTask({ id: task.id, subtasks: next })
    setNewSubtaskTitle('')
  }

  const toggleSubtask = (subId: string): void => {
    const next = task.subtasks.map((st) => (st.id === subId ? { ...st, done: !st.done } : st))
    void updateTask({ id: task.id, subtasks: next })
  }

  const removeSubtask = (subId: string): void => {
    const next = task.subtasks.filter((st) => st.id !== subId)
    void updateTask({ id: task.id, subtasks: next })
  }

  const baseDateKey = task.due_date ?? todayKey
  const baseDow = getDayOfWeekFromKey(baseDateKey)
  const baseDayOfMonth = parseDateKeyParts(baseDateKey).day
  const baseWeekdayName = [
    'Sunday',
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday'
  ][baseDow]

  const handleMakeRoutine = async (recurrenceType: RecurrenceType): Promise<void> => {
    await createRoutine({
      title: task.title,
      category: task.category ?? 'mint',
      tag: task.tag,
      duration_min: task.duration_min ?? 30,
      default_start_time: task.scheduled_start ? formatTimeInputValue(task.scheduled_start) : null,
      subtasks: task.subtasks.map((st) => st.title),
      recurrence_type: recurrenceType,
      interval: 1,
      weekdays: recurrenceType === 'weekly' ? [baseDow] : [],
      month_day: recurrenceType === 'monthly' ? baseDayOfMonth : null,
      start_date: baseDateKey,
      link_task_id: task.id
    })
    setOpenPopover(null)
  }

  const handleSaveTaskNote = (markdown: string): void => {
    if (!markdown.trim()) {
      if (taskNote) {
        void deleteNote(taskNote.id)
      }
      return
    }
    void upsertNote({
      id: taskNote?.id,
      kind: 'task',
      task_id: task.id,
      title: task.title,
      content_md: markdown,
      tags: taskNote?.tags ?? []
    })
  }

  const timeChipLabel = task.scheduled_start
    ? `${formatTimeShort(task.scheduled_start)} · ${formatDuration(task.duration_min ?? 30)}`
    : task.duration_min !== null
      ? formatDuration(task.duration_min)
      : 'Time'

  return (
    <div className="fixed inset-0 z-40 flex justify-end pointer-events-none">
      {/* Transparent Click-Away Layer (keeps calendar completely unobscured) */}
      <div className="flex-1 pointer-events-auto" onClick={() => selectTask(null)} />

      {/* Minimal Document-Flow Slide-Over Sheet */}
      <aside
        className="w-[416px] max-w-[92vw] h-full flex flex-col pointer-events-auto animate-drawer-in"
        style={{
          backgroundColor: 'var(--bg-sidebar)',
          borderLeft: '1px solid var(--border-subtle)',
          boxShadow: 'var(--shadow-drawer)'
        }}
      >
        {/* Quiet Floating Top Actions (no header bar or divider) */}
        <div className="flex items-center justify-between px-6 pt-4 pb-1 shrink-0">
          <span
            className="inline-flex items-center gap-1.5 text-[11px] font-medium transition-opacity duration-200"
            style={{
              color: 'var(--text-muted)',
              opacity: noteDirty ? 1 : 0.65
            }}
          >
            {noteDirty ? (
              <Loader2 size={13} className="animate-spin" aria-label="Saving" />
            ) : task.is_external_gcal ? (
              'Google Calendar event'
            ) : task.google_event_id ? (
              'Synced to Google Calendar'
            ) : null}
          </span>

          <div className="flex items-center gap-1">
            {!task.is_external_gcal && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    void startFocus({
                      taskId: task.id,
                      title: task.title,
                      durationMin: task.duration_min ?? 25
                    })
                  }
                  title={`Start ${formatDuration(task.duration_min ?? 25)} focus session`}
                  className="w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer transition-colors hover:bg-[var(--accent-coral-soft)] hover:text-[var(--accent-coral)]"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <Play size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => void deleteTask(task.id)}
                  title="Delete task"
                  className="w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer transition-colors hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <Trash2 size={14} />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => selectTask(null)}
              title="Close (Esc)"
              className="w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
              style={{ color: 'var(--text-secondary)' }}
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Single Continuous Document Sheet */}
        <div className="flex-1 overflow-y-auto px-6 pt-2 pb-8 flex flex-col">
          {/* Hero Checkbox + Borderless Title */}
          <div className="flex items-start gap-3">
            {!task.is_external_gcal && (
              <div className="mt-[6px]">
                <TaskCheckbox checked={isDone} onToggle={() => void toggleTaskStatus(task.id)} />
              </div>
            )}
            <textarea
              ref={titleRef}
              rows={1}
              readOnly={task.is_external_gcal}
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value.replace(/\r?\n/g, ' '))}
              onBlur={commitTitle}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  e.currentTarget.blur()
                }
              }}
              placeholder="Task title"
              className="flex-1 min-w-0 bg-transparent font-display font-bold text-[22px] tracking-[-0.025em] leading-snug outline-none resize-none overflow-hidden break-words placeholder:text-[var(--text-muted)]"
              style={{
                color: isDone ? 'var(--text-muted)' : 'var(--text-primary)',
                textDecoration: isDone ? 'line-through' : 'none',
                textDecorationColor: 'var(--accent-coral)'
              }}
            />
          </div>

          {/* Single Compact Inline Pill Strip */}
          <div
            ref={pillRowRef}
            className={`relative flex flex-wrap items-center gap-1.5 mt-3.5 ${
              task.is_external_gcal ? '' : 'pl-7'
            }`}
          >
            {task.is_external_gcal ? (
              <>
                {task.due_date && (
                  <span
                    className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-xs font-medium"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      color: 'var(--text-primary)'
                    }}
                  >
                    <Calendar size={12} style={{ color: 'var(--text-secondary)' }} />
                    {formatHumanDate(task.due_date)}
                  </span>
                )}
                <span
                  className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-xs font-medium tabular-nums"
                  style={{
                    backgroundColor: 'var(--accent-coral-soft)',
                    color: 'var(--accent-coral)'
                  }}
                >
                  <Clock size={12} />
                  {timeChipLabel}
                </span>
              </>
            ) : (
              <>
                {/* Date Pill */}
                <div>
                  <button
                    type="button"
                    onClick={() => setOpenPopover((p) => (p === 'date' ? null : 'date'))}
                    className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer hover:bg-[var(--bg-active)]"
                    style={{
                      backgroundColor:
                        openPopover === 'date' ? 'var(--bg-active)' : 'var(--bg-elevated)',
                      color: task.due_date ? 'var(--text-primary)' : 'var(--text-muted)'
                    }}
                  >
                    <Calendar size={12} style={{ color: 'var(--text-secondary)' }} />
                    {task.due_date ? formatHumanDate(task.due_date) : 'No date'}
                  </button>

                  {openPopover === 'date' && (
                    <div
                      className="absolute left-7 top-full mt-1.5 z-50 w-[210px] rounded-xl p-2 space-y-1 animate-modal-in"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        border: '1px solid var(--border-strong)',
                        boxShadow: 'var(--shadow-modal)'
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => handleDueDateChange(todayKey)}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer hover:bg-[var(--bg-hover)]"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        Today
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDueDateChange(addDaysToKey(todayKey, 1))}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer hover:bg-[var(--bg-hover)]"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        Tomorrow
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDueDateChange(addDaysToKey(todayKey, 7))}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer hover:bg-[var(--bg-hover)]"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        Next week
                      </button>
                      <div
                        className="pt-1 mt-1"
                        style={{ borderTop: '1px solid var(--border-subtle)' }}
                      >
                        <input
                          type="date"
                          value={task.due_date ?? ''}
                          onChange={(e) => handleDueDateChange(e.target.value)}
                          className="w-full px-2 py-1 rounded-lg text-xs tabular-nums outline-none"
                          style={{
                            backgroundColor: 'var(--bg-canvas)',
                            color: 'var(--text-primary)',
                            border: '1px solid var(--border-subtle)'
                          }}
                        />
                      </div>
                      {task.due_date && (
                        <button
                          type="button"
                          onClick={() => handleDueDateChange(null)}
                          className="w-full text-left px-2.5 py-1 rounded-lg text-[11px] font-medium cursor-pointer hover:bg-[var(--bg-hover)]"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          Clear date
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Time & Duration Pill */}
                <div>
                  <button
                    type="button"
                    onClick={() => setOpenPopover((p) => (p === 'time' ? null : 'time'))}
                    className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-xs font-medium tabular-nums transition-colors cursor-pointer hover:bg-[var(--bg-active)]"
                    style={{
                      backgroundColor:
                        openPopover === 'time'
                          ? 'var(--bg-active)'
                          : task.scheduled_start
                            ? 'var(--accent-coral-soft)'
                            : 'var(--bg-elevated)',
                      color: task.scheduled_start ? 'var(--accent-coral)' : 'var(--text-secondary)'
                    }}
                  >
                    <Clock size={12} />
                    {timeChipLabel}
                  </button>

                  {openPopover === 'time' && (
                    <div
                      className="absolute left-7 top-full mt-1.5 z-50 w-[236px] rounded-xl p-3 space-y-3 animate-modal-in"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        border: '1px solid var(--border-strong)',
                        boxShadow: 'var(--shadow-modal)'
                      }}
                    >
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <span
                            className="text-[11px] font-medium"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            Start time
                          </span>
                          {task.scheduled_start && (
                            <button
                              type="button"
                              onClick={handleUnschedule}
                              className="inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer hover:underline"
                              style={{ color: 'var(--danger)' }}
                            >
                              <CalendarOff size={10} />
                              Unschedule
                            </button>
                          )}
                        </div>
                        <input
                          type="time"
                          step={900}
                          value={scheduledTimeValue}
                          onChange={(e) => handleScheduleTimeChange(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg text-xs font-medium tabular-nums outline-none"
                          style={{
                            backgroundColor: 'var(--bg-canvas)',
                            color: 'var(--text-primary)',
                            border: '1px solid var(--border-subtle)'
                          }}
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <span
                            className="text-[11px] font-medium"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            Duration
                          </span>
                          {!task.scheduled_start && task.duration_min !== null && (
                            <button
                              type="button"
                              onClick={() => void updateTask({ id: task.id, duration_min: null })}
                              className="text-[11px] font-medium cursor-pointer hover:underline"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              Clear
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-3 gap-1">
                          {DURATION_PRESETS.map((mins) => {
                            const active = task.duration_min === mins
                            return (
                              <button
                                key={mins}
                                type="button"
                                onClick={() => handleDurationChange(mins)}
                                className="py-1 rounded-md text-[11px] font-semibold tabular-nums cursor-pointer transition-colors"
                                style={{
                                  backgroundColor: active
                                    ? 'var(--accent-coral-soft)'
                                    : 'var(--bg-canvas)',
                                  color: active ? 'var(--accent-coral)' : 'var(--text-secondary)'
                                }}
                              >
                                {formatDuration(mins)}
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Category Pill */}
                <div>
                  <button
                    type="button"
                    onClick={() => setOpenPopover((p) => (p === 'category' ? null : 'category'))}
                    className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer hover:bg-[var(--bg-active)]"
                    style={{
                      backgroundColor:
                        openPopover === 'category' ? 'var(--bg-active)' : 'var(--bg-elevated)',
                      color: categoryMeta ? 'var(--text-secondary)' : 'var(--text-muted)'
                    }}
                  >
                    {categoryMeta && (
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: categoryMeta.color }}
                      />
                    )}
                    {categoryMeta ? categoryMeta.shortLabel : 'Category'}
                  </button>

                  {openPopover === 'category' && (
                    <div
                      className="absolute left-7 top-full mt-1.5 z-50 w-[200px] rounded-xl p-1.5 space-y-0.5 animate-modal-in"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        border: '1px solid var(--border-strong)',
                        boxShadow: 'var(--shadow-modal)'
                      }}
                    >
                      {CATEGORIES.map((cat) => {
                        const meta = CATEGORY_META[cat]
                        const active = task.category === cat
                        return (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => {
                              void updateTask({ id: task.id, category: cat })
                              setOpenPopover(null)
                            }}
                            className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer hover:bg-[var(--bg-hover)]"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            <span className="flex items-center gap-2">
                              <span
                                className="w-2.5 h-2.5 rounded-full"
                                style={{ backgroundColor: meta.color }}
                              />
                              {meta.label}
                            </span>
                            {active && <Check size={12} style={{ color: 'var(--accent-coral)' }} />}
                          </button>
                        )
                      })}
                      {task.category && (
                        <button
                          type="button"
                          onClick={() => {
                            void updateTask({ id: task.id, category: null })
                            setOpenPopover(null)
                          }}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg text-[11px] font-medium cursor-pointer hover:bg-[var(--bg-hover)]"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          Clear category
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Project Pill */}
                <div>
                  <button
                    type="button"
                    onClick={() => setOpenPopover((p) => (p === 'project' ? null : 'project'))}
                    className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer hover:bg-[var(--bg-active)]"
                    style={{
                      backgroundColor:
                        openPopover === 'project' ? 'var(--bg-active)' : 'var(--bg-elevated)',
                      color: linkedProject ? 'var(--text-primary)' : 'var(--text-muted)'
                    }}
                  >
                    {linkedProject ? (
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: linkedProject.color }}
                      />
                    ) : (
                      <FolderKanban size={11.5} />
                    )}
                    <span className="max-w-[120px] truncate">
                      {linkedProject ? linkedProject.name : 'Project'}
                    </span>
                  </button>

                  {openPopover === 'project' && (
                    <div
                      className="absolute left-7 top-full mt-1.5 z-50 w-[224px] rounded-xl p-1.5 space-y-0.5 animate-modal-in"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        border: '1px solid var(--border-strong)',
                        boxShadow: 'var(--shadow-modal)'
                      }}
                    >
                      {projects.filter((p) => p.status === 'active').length === 0 ? (
                        <button
                          type="button"
                          onClick={() => {
                            setOpenPopover(null)
                            selectTask(null)
                            setActiveNav('projects')
                          }}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer hover:bg-[var(--bg-hover)]"
                          style={{ color: 'var(--accent-coral)' }}
                        >
                          Create a project...
                        </button>
                      ) : (
                        <>
                          {projects
                            .filter((p) => p.status === 'active')
                            .map((proj) => {
                              const active = task.project_id === proj.id
                              return (
                                <button
                                  key={proj.id}
                                  type="button"
                                  onClick={() => {
                                    void updateTask({ id: task.id, project_id: proj.id })
                                    setOpenPopover(null)
                                  }}
                                  className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer hover:bg-[var(--bg-hover)]"
                                  style={{ color: 'var(--text-primary)' }}
                                >
                                  <span className="flex items-center gap-2 min-w-0">
                                    <span
                                      className="w-2.5 h-2.5 rounded-full shrink-0"
                                      style={{ backgroundColor: proj.color }}
                                    />
                                    <span className="truncate">{proj.name}</span>
                                  </span>
                                  {active && (
                                    <Check
                                      size={12}
                                      className="shrink-0"
                                      style={{ color: 'var(--accent-coral)' }}
                                    />
                                  )}
                                </button>
                              )
                            })}
                          {linkedProject && (
                            <>
                              <div
                                className="my-1"
                                style={{ borderTop: '1px solid var(--border-subtle)' }}
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  selectProject(linkedProject.id)
                                  setOpenPopover(null)
                                  selectTask(null)
                                  setActiveNav('projects')
                                }}
                                className="w-full text-left px-2.5 py-1.5 rounded-lg text-[11.5px] font-medium cursor-pointer hover:bg-[var(--bg-hover)]"
                                style={{ color: 'var(--text-secondary)' }}
                              >
                                Open project
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  void updateTask({ id: task.id, project_id: null })
                                  setOpenPopover(null)
                                }}
                                className="w-full text-left px-2.5 py-1.5 rounded-lg text-[11px] font-medium cursor-pointer hover:bg-[var(--bg-hover)]"
                                style={{ color: 'var(--text-muted)' }}
                              >
                                Remove from project
                              </button>
                            </>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>

                {/* Repeat / Routine Pill */}
                <div>
                  <button
                    type="button"
                    onClick={() => setOpenPopover((p) => (p === 'repeat' ? null : 'repeat'))}
                    className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer hover:bg-[var(--bg-active)]"
                    style={{
                      backgroundColor:
                        openPopover === 'repeat'
                          ? 'var(--bg-active)'
                          : linkedRoutine
                            ? 'var(--accent-coral-soft)'
                            : 'var(--bg-elevated)',
                      color: linkedRoutine ? 'var(--accent-coral)' : 'var(--text-muted)'
                    }}
                  >
                    <Repeat size={11.5} />
                    {linkedRoutine ? formatRecurrenceSummary(linkedRoutine) : 'Repeat'}
                  </button>

                  {openPopover === 'repeat' && (
                    <div
                      className="absolute left-7 top-full mt-1.5 z-50 w-[224px] rounded-xl p-1.5 space-y-0.5 animate-modal-in"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        border: '1px solid var(--border-strong)',
                        boxShadow: 'var(--shadow-modal)'
                      }}
                    >
                      {linkedRoutine ? (
                        <>
                          <div className="px-2.5 py-1.5">
                            <div
                              className="text-xs font-semibold"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {formatRecurrenceSummary(linkedRoutine)}
                            </div>
                            <div
                              className="text-[11px] mt-0.5"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              {linkedRoutine.active ? 'Active · 14 days ahead' : 'Paused routine'}
                            </div>
                          </div>
                          <div
                            className="my-1"
                            style={{ borderTop: '1px solid var(--border-subtle)' }}
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setOpenPopover(null)
                              selectTask(null)
                              setActiveNav('routines')
                            }}
                            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer hover:bg-[var(--bg-hover)]"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            <Repeat size={12} />
                            Manage in Routines
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              void toggleRoutineActive(linkedRoutine.id)
                              setOpenPopover(null)
                            }}
                            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer hover:bg-[var(--bg-hover)]"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            {linkedRoutine.active ? <Pause size={12} /> : <Play size={12} />}
                            {linkedRoutine.active ? 'Pause routine' : 'Resume routine'}
                          </button>
                        </>
                      ) : (
                        <>
                          <div
                            className="px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-wider"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            Make repeating routine
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleMakeRoutine('daily')}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer hover:bg-[var(--bg-hover)]"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            Every day
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleMakeRoutine('weekdays')}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer hover:bg-[var(--bg-hover)]"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            Weekdays (Mon–Fri)
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleMakeRoutine('weekly')}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer hover:bg-[var(--bg-hover)]"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            Every {baseWeekdayName}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleMakeRoutine('monthly')}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer hover:bg-[var(--bg-hover)]"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            Monthly on day {baseDayOfMonth}
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>

                {/* Inline Tag Pill */}
                {editingTag ? (
                  <div
                    className="inline-flex items-center gap-0.5 px-2 py-1 rounded-md"
                    style={{ backgroundColor: 'var(--bg-elevated)' }}
                  >
                    <Hash size={11} style={{ color: 'var(--text-muted)' }} />
                    <input
                      ref={tagInputRef}
                      type="text"
                      value={tagDraft}
                      onChange={(e) => setTagDraft(e.target.value)}
                      onBlur={commitTag}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitTag()
                        if (e.key === 'Escape') {
                          setTagDraft(task.tag ?? '')
                          setEditingTag(false)
                        }
                      }}
                      placeholder="tag"
                      className="w-20 bg-transparent text-xs outline-none placeholder:text-[var(--text-muted)]"
                      style={{ color: 'var(--text-primary)' }}
                    />
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setOpenPopover(null)
                      setEditingTag(true)
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer hover:bg-[var(--bg-active)]"
                    style={{
                      backgroundColor: task.tag ? 'var(--bg-elevated)' : 'transparent',
                      color: task.tag ? 'var(--text-secondary)' : 'var(--text-muted)'
                    }}
                  >
                    <Hash size={11} />
                    {task.tag ?? 'tag'}
                  </button>
                )}
              </>
            )}
          </div>

          {/* Quiet Hairline Separator */}
          <div className="h-px my-5" style={{ backgroundColor: 'var(--border-subtle)' }} />

          {/* Borderless Markdown Notes directly on the sheet */}
          <div className="flex-1 min-h-[160px] pl-1">
            <MarkdownEditor
              noteKey={`task-note-${task.id}`}
              initialMarkdown={taskNote?.content_md ?? ''}
              placeholder={task.is_external_gcal ? 'Add meeting notes...' : 'Add notes...'}
              onSave={handleSaveTaskNote}
              onDirtyChange={setNoteDirty}
            />
          </div>

          {/* Minimal Subtasks Section tucked cleanly at bottom */}
          {!task.is_external_gcal && (
            <div
              className="mt-6 pt-4 space-y-1"
              style={{ borderTop: '1px solid var(--border-subtle)' }}
            >
              {task.subtasks.map((st) => (
                <div
                  key={st.id}
                  className="group flex items-center gap-2.5 py-1.5 px-1 rounded-lg hover:bg-[var(--bg-hover)]"
                >
                  <TaskCheckbox checked={st.done} onToggle={() => toggleSubtask(st.id)} size="sm" />
                  <span
                    className="flex-1 text-[13.5px]"
                    style={{
                      color: st.done ? 'var(--text-muted)' : 'var(--text-primary)',
                      textDecoration: st.done ? 'line-through' : 'none',
                      textDecorationColor: 'var(--accent-coral)'
                    }}
                  >
                    {st.title}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeSubtask(st.id)}
                    className="opacity-0 group-hover:opacity-100 p-1 rounded cursor-pointer hover:bg-[var(--bg-active)]"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <X size={12} />
                  </button>
                </div>
              ))}

              <form onSubmit={handleAddSubtask} className="flex items-center gap-2.5 py-1.5 px-1">
                <Plus size={14} style={{ color: 'var(--text-muted)' }} />
                <input
                  type="text"
                  value={newSubtaskTitle}
                  onChange={(e) => setNewSubtaskTitle(e.target.value)}
                  placeholder={
                    task.subtasks.length > 0 ? 'Add another subtask...' : 'Add subtask...'
                  }
                  className="flex-1 bg-transparent text-[13px] outline-none placeholder:text-[var(--text-muted)]"
                  style={{ color: 'var(--text-primary)' }}
                />
              </form>
            </div>
          )}
        </div>
      </aside>
    </div>
  )
}
