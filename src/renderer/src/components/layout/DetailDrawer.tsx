import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  AlignLeft,
  Calendar,
  CalendarOff,
  Clock,
  ExternalLink,
  FolderKanban,
  Hash,
  Inbox,
  Loader2,
  Pause,
  Play,
  Plus,
  Repeat,
  Tag,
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
  createScheduledRange,
  formatDateKey,
  formatDateSpan,
  formatDuration,
  formatHumanDate,
  formatTimeInputValue,
  formatTimeShort,
  getTodayKey,
  isMultiDayTask,
  minutesFromMidnight
} from '@renderer/utils/dateUtils'
import { TaskCheckbox } from '@renderer/components/tasks/HandDrawnStrike'
import { MarkdownEditor } from '@renderer/components/notes/MarkdownEditor'
import { DatePickerPopover } from '@renderer/components/ui/DatePickerPopover'
import { TimePickerPopover } from '@renderer/components/ui/TimePickerPopover'
import {
  SelectPopover,
  TagPickerPopover,
  type PickerOption
} from '@renderer/components/ui/SelectPopover'

const CATEGORIES: TaskCategory[] = ['mint', 'lavender', 'sky', 'amber', 'rose']

type ActivePicker = 'project' | 'date' | 'time' | 'category' | 'repeat' | 'tag' | null

export function DetailDrawer(): React.JSX.Element | null {
  const selectedTaskId = useJotStore((s) => s.selectedTaskId)
  const tasks = useJotStore((s) => s.tasks)
  const task = tasks.find((t) => t.id === selectedTaskId) ?? null
  if (!task) return null
  return <TaskDetailModalContent key={task.id} task={task} />
}

function TaskDetailModalContent({ task }: { task: Task }): React.JSX.Element {
  const tasks = useJotStore((s) => s.tasks)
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
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('')
  const [noteDirty, setNoteDirty] = useState(false)
  const [openPicker, setOpenPicker] = useState<ActivePicker>(null)
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null)

  const titleRef = useRef<HTMLTextAreaElement>(null)

  useLayoutEffect(() => {
    const el = titleRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [titleDraft])

  const existingTags = useMemo(() => {
    const set = new Set<string>()
    for (const t of tasks) {
      if (t.tag) set.add(t.tag)
    }
    for (const r of routines) {
      if (r.tag) set.add(r.tag)
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b))
  }, [tasks, routines])

  const openPickerFor = (picker: Exclude<ActivePicker, null>, el: HTMLElement): void => {
    if (openPicker === picker) {
      setOpenPicker(null)
      setAnchorEl(null)
    } else {
      setAnchorEl(el)
      setOpenPicker(picker)
    }
  }

  const closePicker = (): void => {
    setOpenPicker(null)
    setAnchorEl(null)
  }

  const isDone = task.status === 'done'
  const todayKey = getTodayKey()
  const scheduledTimeValue = task.scheduled_start ? formatTimeInputValue(task.scheduled_start) : ''
  const categoryMeta = task.category ? CATEGORY_META[task.category] : null
  const activeProjects = projects.filter((p) => p.status === 'active')
  const doneSubtasksCount = task.subtasks.filter((st) => st.done).length

  const commitTitle = (): void => {
    const trimmed = titleDraft.trim()
    if (trimmed && trimmed !== task.title) {
      void updateTask({ id: task.id, title: trimmed })
    } else {
      setTitleDraft(task.title)
    }
  }

  const handleDurationChange = (minutes: number | null): void => {
    if (minutes === null) {
      if (!task.scheduled_start) {
        void updateTask({ id: task.id, duration_min: null })
      }
      return
    }
    if (task.scheduled_start) {
      const dateKey = formatDateKey(new Date(task.scheduled_start))
      const startMin = minutesFromMidnight(task.scheduled_start)
      const range = createScheduledRange(dateKey, startMin, minutes)
      void updateTask({ id: task.id, ...range })
    } else {
      void updateTask({ id: task.id, duration_min: minutes })
    }
  }

  const handleTimeChange = (timeStr: string | null): void => {
    if (!timeStr) {
      void updateTask({
        id: task.id,
        scheduled_start: null,
        scheduled_end: null
      })
      return
    }
    const [hh, mm] = timeStr.split(':').map(Number)
    if (Number.isNaN(hh) || Number.isNaN(mm)) return
    const dateKey = task.due_date ?? todayKey
    const range = createScheduledRange(dateKey, hh * 60 + mm, task.duration_min ?? 30)
    void updateTask({
      id: task.id,
      due_date: dateKey,
      end_date: null,
      ...range
    })
  }

  const handleDateChange = (dateStr: string | null, endStr?: string | null): void => {
    const nextDate = dateStr || null
    const nextEnd = nextDate && endStr && endStr > nextDate ? endStr : null

    if (!nextDate) {
      void updateTask({
        id: task.id,
        due_date: null,
        end_date: null,
        scheduled_start: null,
        scheduled_end: null
      })
      return
    }

    if (nextEnd) {
      void updateTask({
        id: task.id,
        due_date: nextDate,
        end_date: nextEnd,
        scheduled_start: null,
        scheduled_end: null
      })
      return
    }

    if (task.scheduled_start) {
      const startMin = minutesFromMidnight(task.scheduled_start)
      const range = createScheduledRange(nextDate, startMin, task.duration_min ?? 30)
      void updateTask({ id: task.id, due_date: nextDate, end_date: null, ...range })
    } else {
      void updateTask({ id: task.id, due_date: nextDate, end_date: null })
    }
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

  const dateDisplayLabel = isMultiDayTask(task)
    ? formatDateSpan(task.due_date as string, task.end_date as string)
    : task.due_date
      ? formatHumanDate(task.due_date)
      : null

  const timeDisplayLabel = task.scheduled_start
    ? `${formatTimeShort(task.scheduled_start)} · ${formatDuration(task.duration_min ?? 30)}`
    : task.duration_min !== null
      ? formatDuration(task.duration_min)
      : null

  const defaultBreadcrumbLabel = !task.due_date
    ? 'Inbox'
    : task.due_date === todayKey
      ? 'Today'
      : 'Upcoming'

  // Build Project picker options
  const projectOptions: PickerOption[] = [
    {
      id: '__inbox__',
      label: 'Inbox',
      icon: <Inbox size={13.5} style={{ color: 'var(--text-muted)' }} />,
      selected: !task.project_id,
      onSelect: () => void updateTask({ id: task.id, project_id: null })
    },
    ...activeProjects.map((proj) => {
      const openCount = tasks.filter((t) => t.project_id === proj.id && t.status !== 'done').length
      return {
        id: proj.id,
        label: proj.name,
        dotColor: proj.color,
        hint: openCount > 0 ? String(openCount) : undefined,
        selected: task.project_id === proj.id,
        onSelect: () => void updateTask({ id: task.id, project_id: proj.id })
      }
    })
  ]

  const projectFooterOptions: PickerOption[] = linkedProject
    ? [
        {
          id: '__open_project__',
          label: `Open "${linkedProject.name}"`,
          icon: <ExternalLink size={12.5} style={{ color: 'var(--text-muted)' }} />,
          onSelect: () => {
            selectProject(linkedProject.id)
            selectTask(null)
            setActiveNav('projects')
          }
        }
      ]
    : [
        {
          id: '__create_project__',
          label: 'Create a project...',
          icon: <Plus size={13} style={{ color: 'var(--accent-coral)' }} />,
          onSelect: () => {
            selectTask(null)
            setActiveNav('projects')
          }
        }
      ]

  // Build Category picker options
  const categoryOptions: PickerOption[] = CATEGORIES.map((cat) => {
    const meta = CATEGORY_META[cat]
    return {
      id: cat,
      label: meta.label,
      dotColor: meta.color,
      selected: task.category === cat,
      onSelect: () => void updateTask({ id: task.id, category: cat })
    }
  })

  const categoryFooterOptions: PickerOption[] = task.category
    ? [
        {
          id: '__clear_cat__',
          label: 'Clear category',
          icon: <X size={12.5} style={{ color: 'var(--text-muted)' }} />,
          onSelect: () => void updateTask({ id: task.id, category: null })
        }
      ]
    : []

  // Build Repeat picker options
  const repeatOptions: PickerOption[] = linkedRoutine
    ? [
        {
          id: '__manage_routine__',
          label: 'Manage in Routines',
          hint: linkedRoutine.active ? 'Active' : 'Paused',
          icon: <Repeat size={13} style={{ color: 'var(--accent-coral)' }} />,
          onSelect: () => {
            selectTask(null)
            setActiveNav('routines')
          }
        },
        {
          id: '__toggle_routine__',
          label: linkedRoutine.active ? 'Pause routine' : 'Resume routine',
          icon: linkedRoutine.active ? (
            <Pause size={13} style={{ color: 'var(--text-secondary)' }} />
          ) : (
            <Play size={13} style={{ color: 'var(--text-secondary)' }} />
          ),
          onSelect: () => void toggleRoutineActive(linkedRoutine.id)
        }
      ]
    : [
        {
          id: 'daily',
          label: 'Every day',
          icon: <Repeat size={13} style={{ color: 'var(--text-muted)' }} />,
          onSelect: () => void handleMakeRoutine('daily')
        },
        {
          id: 'weekdays',
          label: 'Weekdays',
          hint: 'Mon–Fri',
          icon: <Repeat size={13} style={{ color: 'var(--text-muted)' }} />,
          onSelect: () => void handleMakeRoutine('weekdays')
        },
        {
          id: 'weekly',
          label: `Every ${baseWeekdayName}`,
          hint: 'Weekly',
          icon: <Repeat size={13} style={{ color: 'var(--text-muted)' }} />,
          onSelect: () => void handleMakeRoutine('weekly')
        },
        {
          id: 'monthly',
          label: 'Monthly',
          hint: `Day ${baseDayOfMonth}`,
          icon: <Repeat size={13} style={{ color: 'var(--text-muted)' }} />,
          onSelect: () => void handleMakeRoutine('monthly')
        }
      ]

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 sm:p-6"
      style={{
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        backdropFilter: 'blur(2px)'
      }}
      onClick={() => selectTask(null)}
    >
      {/* Centered Two-Column Modal */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Task details"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[820px] h-[min(640px,84vh)] rounded-2xl overflow-hidden flex flex-col animate-modal-in"
        style={{
          backgroundColor: 'var(--bg-canvas)',
          border: '1px solid var(--border-strong)',
          boxShadow: 'var(--shadow-modal)'
        }}
      >
        {/* Top Bar: Breadcrumb on Left, Actions on Right */}
        <header
          className="h-[46px] px-5 flex items-center justify-between gap-3 shrink-0"
          style={{ borderBottom: '1px solid var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {linkedProject ? (
              <button
                type="button"
                onClick={() => {
                  selectProject(linkedProject.id)
                  selectTask(null)
                  setActiveNav('projects')
                }}
                className="inline-flex items-center gap-2 px-2 py-1 -ml-2 rounded-lg text-[12.5px] font-medium transition-colors cursor-pointer hover:bg-[var(--bg-hover)] min-w-0"
                style={{ color: 'var(--text-primary)' }}
                title="Open project"
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: linkedProject.color }}
                />
                <span className="truncate">{linkedProject.name}</span>
              </button>
            ) : task.is_external_gcal ? (
              <span
                className="inline-flex items-center gap-1.5 text-[12.5px] font-medium"
                style={{ color: 'var(--text-secondary)' }}
              >
                <Calendar size={13.5} style={{ color: 'var(--text-muted)' }} />
                Google Calendar
              </span>
            ) : (
              <span
                className="inline-flex items-center gap-1.5 text-[12.5px] font-medium"
                style={{ color: 'var(--text-secondary)' }}
              >
                {!task.due_date ? (
                  <Inbox size={13.5} style={{ color: 'var(--text-muted)' }} />
                ) : (
                  <Calendar size={13.5} style={{ color: 'var(--text-muted)' }} />
                )}
                {defaultBreadcrumbLabel}
              </span>
            )}

            {noteDirty && (
              <Loader2
                size={13}
                className="animate-spin shrink-0"
                style={{ color: 'var(--text-muted)' }}
                aria-label="Saving"
              />
            )}

            {!noteDirty && task.google_event_id && !task.is_external_gcal && (
              <span
                className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-medium"
                style={{ color: 'var(--text-muted)' }}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: 'var(--accent-coral)' }}
                />
                Synced to Google Calendar
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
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
                  <Play size={13.5} />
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
        </header>

        {/* Two-Column Body */}
        <div className="flex-1 flex flex-col sm:flex-row min-h-0">
          {/* Left Column: Title, Notes, Sub-tasks */}
          <main className="flex-1 min-w-0 overflow-y-auto px-7 py-6 flex flex-col">
            {/* Hero Checkbox + Title */}
            <div className="flex items-start gap-3">
              {!task.is_external_gcal && (
                <div className="mt-[5px]">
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
                className="flex-1 min-w-0 bg-transparent font-display font-bold text-[20px] tracking-[-0.02em] leading-snug outline-none resize-none overflow-hidden break-words placeholder:text-[var(--text-muted)]"
                style={{
                  color: isDone ? 'var(--text-muted)' : 'var(--text-primary)',
                  textDecoration: isDone ? 'line-through' : 'none',
                  textDecorationColor: 'var(--accent-coral)'
                }}
              />
            </div>

            {/* Description / Markdown Notes */}
            <div className={`flex items-start gap-2.5 mt-3 ${task.is_external_gcal ? '' : 'pl-7'}`}>
              <AlignLeft
                size={14}
                className="mt-[4px] shrink-0"
                style={{ color: 'var(--text-muted)' }}
              />
              <div className="flex-1 min-w-0 min-h-[120px]">
                <MarkdownEditor
                  noteKey={`task-note-${task.id}`}
                  initialMarkdown={taskNote?.content_md ?? ''}
                  placeholder={task.is_external_gcal ? 'Add meeting notes...' : 'Description'}
                  onSave={handleSaveTaskNote}
                  onDirtyChange={setNoteDirty}
                />
              </div>
            </div>

            {/* Sub-tasks */}
            {!task.is_external_gcal && (
              <div
                className="mt-5 pt-4 pl-7"
                style={{ borderTop: '1px solid var(--border-subtle)' }}
              >
                {task.subtasks.length > 0 && (
                  <div className="flex items-center justify-between mb-2">
                    <span
                      className="text-[11.5px] font-semibold"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      Sub-tasks
                    </span>
                    <span
                      className="text-[11px] font-medium tabular-nums"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {doneSubtasksCount}/{task.subtasks.length}
                    </span>
                  </div>
                )}

                <div className="space-y-0.5">
                  {task.subtasks.map((st) => (
                    <div
                      key={st.id}
                      className="group flex items-center gap-2.5 py-1.5 px-1.5 -mx-1.5 rounded-lg hover:bg-[var(--bg-hover)]"
                    >
                      <TaskCheckbox
                        checked={st.done}
                        onToggle={() => toggleSubtask(st.id)}
                        size="sm"
                      />
                      <span
                        className="flex-1 text-[13.5px] leading-snug"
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
                        title="Remove sub-task"
                        className="opacity-0 group-hover:opacity-100 p-1 rounded cursor-pointer hover:bg-[var(--bg-active)]"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        <X size={12} />
                      </button>
                    </div>
                  ))}
                </div>

                <form
                  onSubmit={handleAddSubtask}
                  className="flex items-center gap-2 py-1.5 px-1.5 -mx-1.5 mt-0.5 rounded-lg transition-colors focus-within:bg-[var(--bg-hover)]"
                >
                  <Plus size={14} style={{ color: 'var(--text-muted)' }} />
                  <input
                    type="text"
                    value={newSubtaskTitle}
                    onChange={(e) => setNewSubtaskTitle(e.target.value)}
                    placeholder={task.subtasks.length > 0 ? 'Add another sub-task' : 'Add sub-task'}
                    className="flex-1 bg-transparent text-[13px] font-medium outline-none placeholder:text-[var(--text-muted)]"
                    style={{ color: 'var(--text-primary)' }}
                  />
                </form>
              </div>
            )}
          </main>

          {/* Right Metadata Sidebar */}
          <aside
            className="w-full sm:w-[272px] shrink-0 overflow-y-auto px-5 py-4 border-t sm:border-t-0 sm:border-l"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--bg-elevated) 55%, var(--bg-canvas))',
              borderColor: 'var(--border-subtle)'
            }}
          >
            {task.is_external_gcal ? (
              <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="pb-3.5">
                  <div
                    className="text-[11.5px] font-semibold mb-1.5"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Date
                  </div>
                  <div
                    className="flex items-center gap-2 text-[13px] font-medium"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    <Calendar size={13.5} style={{ color: 'var(--text-secondary)' }} />
                    {dateDisplayLabel ?? 'No date'}
                  </div>
                </div>

                {timeDisplayLabel && (
                  <div className="py-3.5">
                    <div
                      className="text-[11.5px] font-semibold mb-1.5"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      Time
                    </div>
                    <div
                      className="flex items-center gap-2 text-[13px] font-medium tabular-nums"
                      style={{ color: 'var(--accent-coral)' }}
                    >
                      <Clock size={13.5} />
                      {timeDisplayLabel}
                    </div>
                  </div>
                )}

                <div className="pt-3.5">
                  <p
                    className="text-[11.5px] leading-relaxed"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Synced from Google Calendar. Edit time or title in Google Calendar, or add local
                    meeting notes on the left.
                  </p>
                </div>
              </div>
            ) : (
              <div>
                {/* 1. Project */}
                <div className="pb-3" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                  <div
                    className="text-[11.5px] font-semibold mb-1"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Project
                  </div>
                  <button
                    type="button"
                    onClick={(e) => openPickerFor('project', e.currentTarget)}
                    className="w-full flex items-center gap-2 px-2 py-1.5 -mx-2 rounded-lg text-[13px] font-medium transition-colors cursor-pointer hover:bg-[var(--bg-hover)]"
                    style={{
                      backgroundColor: openPicker === 'project' ? 'var(--bg-active)' : undefined,
                      color: linkedProject ? 'var(--text-primary)' : 'var(--text-secondary)'
                    }}
                  >
                    {linkedProject ? (
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: linkedProject.color }}
                      />
                    ) : (
                      <FolderKanban
                        size={13.5}
                        className="shrink-0"
                        style={{ color: 'var(--text-muted)' }}
                      />
                    )}
                    <span className="truncate">{linkedProject ? linkedProject.name : 'Inbox'}</span>
                  </button>
                </div>

                {/* 2. Date */}
                <div className="py-3" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                  <div className="flex items-center justify-between mb-1">
                    <span
                      className="text-[11.5px] font-semibold"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      Date
                    </span>
                    {task.due_date && (
                      <button
                        type="button"
                        onClick={() => handleDateChange(null, null)}
                        title="Clear date"
                        className="w-5 h-5 rounded flex items-center justify-center cursor-pointer hover:bg-[var(--bg-hover)]"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        <X size={12} />
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={(e) => openPickerFor('date', e.currentTarget)}
                    className="w-full flex items-center gap-2 px-2 py-1.5 -mx-2 rounded-lg text-[13px] font-medium transition-colors cursor-pointer hover:bg-[var(--bg-hover)]"
                    style={{
                      backgroundColor: openPicker === 'date' ? 'var(--bg-active)' : undefined,
                      color: isMultiDayTask(task)
                        ? 'var(--accent-coral)'
                        : dateDisplayLabel
                          ? 'var(--text-primary)'
                          : 'var(--text-muted)'
                    }}
                  >
                    <Calendar
                      size={13.5}
                      className="shrink-0"
                      style={{
                        color: isMultiDayTask(task)
                          ? 'var(--accent-coral)'
                          : dateDisplayLabel
                            ? 'var(--text-secondary)'
                            : 'var(--text-muted)'
                      }}
                    />
                    <span className="truncate">{dateDisplayLabel ?? 'Add date'}</span>
                  </button>
                </div>

                {/* 3. Time & Duration */}
                <div className="py-3" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                  <div className="flex items-center justify-between mb-1">
                    <span
                      className="text-[11.5px] font-semibold"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      Time & Duration
                    </span>
                    {task.scheduled_start ? (
                      <button
                        type="button"
                        onClick={() => handleTimeChange(null)}
                        title="Unschedule"
                        className="w-5 h-5 rounded flex items-center justify-center cursor-pointer hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        <CalendarOff size={12} />
                      </button>
                    ) : task.duration_min !== null ? (
                      <button
                        type="button"
                        onClick={() => handleDurationChange(null)}
                        title="Clear duration"
                        className="w-5 h-5 rounded flex items-center justify-center cursor-pointer hover:bg-[var(--bg-hover)]"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        <X size={12} />
                      </button>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    onClick={(e) => openPickerFor('time', e.currentTarget)}
                    className="w-full flex items-center gap-2 px-2 py-1.5 -mx-2 rounded-lg text-[13px] font-medium tabular-nums transition-colors cursor-pointer hover:bg-[var(--bg-hover)]"
                    style={{
                      backgroundColor: openPicker === 'time' ? 'var(--bg-active)' : undefined,
                      color: task.scheduled_start
                        ? 'var(--accent-coral)'
                        : timeDisplayLabel
                          ? 'var(--text-primary)'
                          : 'var(--text-muted)'
                    }}
                  >
                    <Clock
                      size={13.5}
                      className="shrink-0"
                      style={{
                        color: task.scheduled_start
                          ? 'var(--accent-coral)'
                          : timeDisplayLabel
                            ? 'var(--text-secondary)'
                            : 'var(--text-muted)'
                      }}
                    />
                    <span className="truncate">{timeDisplayLabel ?? 'Add time'}</span>
                  </button>
                </div>

                {/* 4. Category */}
                <div className="py-3" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                  <div className="flex items-center justify-between mb-1">
                    <span
                      className="text-[11.5px] font-semibold"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      Category
                    </span>
                    {task.category && (
                      <button
                        type="button"
                        onClick={() => void updateTask({ id: task.id, category: null })}
                        title="Clear category"
                        className="w-5 h-5 rounded flex items-center justify-center cursor-pointer hover:bg-[var(--bg-hover)]"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        <X size={12} />
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={(e) => openPickerFor('category', e.currentTarget)}
                    className="w-full flex items-center gap-2 px-2 py-1.5 -mx-2 rounded-lg text-[13px] font-medium transition-colors cursor-pointer hover:bg-[var(--bg-hover)]"
                    style={{
                      backgroundColor: openPicker === 'category' ? 'var(--bg-active)' : undefined,
                      color: categoryMeta ? 'var(--text-primary)' : 'var(--text-muted)'
                    }}
                  >
                    {categoryMeta ? (
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: categoryMeta.color }}
                      />
                    ) : (
                      <Tag
                        size={13.5}
                        className="shrink-0"
                        style={{ color: 'var(--text-muted)' }}
                      />
                    )}
                    <span className="truncate">{categoryMeta ? categoryMeta.label : 'None'}</span>
                  </button>
                </div>

                {/* 5. Repeat / Routine */}
                <div className="py-3" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                  <div
                    className="text-[11.5px] font-semibold mb-1"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Repeat
                  </div>
                  <button
                    type="button"
                    onClick={(e) => openPickerFor('repeat', e.currentTarget)}
                    className="w-full flex items-center gap-2 px-2 py-1.5 -mx-2 rounded-lg text-[13px] font-medium transition-colors cursor-pointer hover:bg-[var(--bg-hover)]"
                    style={{
                      backgroundColor: openPicker === 'repeat' ? 'var(--bg-active)' : undefined,
                      color: linkedRoutine ? 'var(--accent-coral)' : 'var(--text-muted)'
                    }}
                  >
                    <Repeat
                      size={13.5}
                      className="shrink-0"
                      style={{
                        color: linkedRoutine ? 'var(--accent-coral)' : 'var(--text-muted)'
                      }}
                    />
                    <span className="truncate">
                      {linkedRoutine ? formatRecurrenceSummary(linkedRoutine) : 'Does not repeat'}
                    </span>
                  </button>
                </div>

                {/* 6. Tag */}
                <div className="pt-3">
                  <div className="flex items-center justify-between mb-1">
                    <span
                      className="text-[11.5px] font-semibold"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      Tag
                    </span>
                    <button
                      type="button"
                      onClick={(e) => openPickerFor('tag', e.currentTarget)}
                      title={task.tag ? 'Change tag' : 'Add tag'}
                      className="w-5 h-5 rounded flex items-center justify-center cursor-pointer hover:bg-[var(--bg-hover)]"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <Plus size={13} />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => openPickerFor('tag', e.currentTarget)}
                    className="w-full flex items-center gap-2 px-2 py-1.5 -mx-2 rounded-lg text-[13px] font-medium transition-colors cursor-pointer hover:bg-[var(--bg-hover)]"
                    style={{
                      backgroundColor: openPicker === 'tag' ? 'var(--bg-active)' : undefined,
                      color: task.tag ? 'var(--text-primary)' : 'var(--text-muted)'
                    }}
                  >
                    <Hash
                      size={13.5}
                      className="shrink-0"
                      style={{ color: task.tag ? 'var(--text-secondary)' : 'var(--text-muted)' }}
                    />
                    <span className="truncate">{task.tag ?? 'Add tag'}</span>
                  </button>
                </div>
              </div>
            )}
          </aside>
        </div>
      </div>

      {/* Floating Portal Pickers */}
      <SelectPopover
        open={openPicker === 'project'}
        anchorEl={anchorEl}
        onClose={closePicker}
        width={260}
        align="right"
        searchable
        searchPlaceholder="Type a project..."
        options={projectOptions}
        footerOptions={projectFooterOptions}
      />

      <DatePickerPopover
        open={openPicker === 'date'}
        anchorEl={anchorEl}
        onClose={closePicker}
        value={task.due_date}
        endDate={task.end_date}
        allowRange
        align="right"
        onChange={handleDateChange}
      />

      <TimePickerPopover
        open={openPicker === 'time'}
        anchorEl={anchorEl}
        onClose={closePicker}
        value={scheduledTimeValue}
        durationMin={task.duration_min}
        showDuration
        align="right"
        onChangeTime={handleTimeChange}
        onChangeDuration={handleDurationChange}
      />

      <SelectPopover
        open={openPicker === 'category'}
        anchorEl={anchorEl}
        onClose={closePicker}
        width={244}
        align="right"
        headerText="Category"
        options={categoryOptions}
        footerOptions={categoryFooterOptions}
      />

      <SelectPopover
        open={openPicker === 'repeat'}
        anchorEl={anchorEl}
        onClose={closePicker}
        width={256}
        align="right"
        headerText={
          linkedRoutine ? formatRecurrenceSummary(linkedRoutine) : 'Make repeating routine'
        }
        options={repeatOptions}
      />

      <TagPickerPopover
        open={openPicker === 'tag'}
        anchorEl={anchorEl}
        onClose={closePicker}
        value={task.tag}
        existingTags={existingTags}
        align="right"
        onChange={(tag) => void updateTask({ id: task.id, tag })}
      />
    </div>
  )
}
