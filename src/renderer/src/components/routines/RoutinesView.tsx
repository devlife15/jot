import { useMemo, useState } from 'react'
import {
  Calendar,
  CheckSquare,
  Clock,
  Hash,
  Pause,
  Play,
  Plus,
  Repeat,
  Sparkles,
  Trash2,
  X
} from 'lucide-react'
import {
  CATEGORY_META,
  type CreateRoutineInput,
  type RecurrenceType,
  type Routine,
  type TaskCategory
} from '@shared/types'
import {
  formatRecurrenceSummary,
  formatTime24To12,
  getDayOfWeekFromKey,
  getNextMatchingDateKey,
  parseDateKeyParts,
  WEEKDAYS_MONDAY_FIRST
} from '@shared/recurrence'
import { useJotStore } from '@renderer/store/useJotStore'
import { formatDuration, formatHumanDate, getTodayKey } from '@renderer/utils/dateUtils'
import { TimePickerPopover } from '@renderer/components/ui/TimePickerPopover'

const DURATION_PRESETS = [15, 30, 45, 60, 90, 120]
const CATEGORIES: TaskCategory[] = ['mint', 'lavender', 'sky', 'amber', 'rose']

interface StarterTemplate {
  label: string
  description: string
  input: CreateRoutineInput
}

const STARTER_TEMPLATES: StarterTemplate[] = [
  {
    label: 'Daily Review',
    description: 'Every day · 15m · 8:30 PM',
    input: {
      title: 'Daily Review',
      category: 'lavender',
      tag: 'review',
      duration_min: 15,
      default_start_time: '20:30',
      recurrence_type: 'daily',
      interval: 1,
      subtasks: [
        'Clear inbox & daily scratchpad',
        'Check off completed tasks',
        "Preview tomorrow's schedule"
      ]
    }
  },
  {
    label: 'Weekly Review',
    description: 'Every Sun · 45m · 6:00 PM',
    input: {
      title: 'Weekly Review',
      category: 'mint',
      tag: 'review',
      duration_min: 45,
      default_start_time: '18:00',
      recurrence_type: 'weekly',
      interval: 1,
      weekdays: [0],
      subtasks: [
        'Process inbox to zero',
        'Triage overdue tasks',
        'Set Weekly Focus intentions',
        'Balance Mon–Sun in Weekly Planner'
      ]
    }
  },
  {
    label: 'Morning Kickoff',
    description: 'Weekdays · 15m · 9:00 AM',
    input: {
      title: 'Morning Kickoff',
      category: 'sky',
      tag: 'planning',
      duration_min: 15,
      default_start_time: '09:00',
      recurrence_type: 'weekdays',
      interval: 1,
      subtasks: ['Pick top 3 priorities', 'Time-block first deep work session']
    }
  }
]

type EditorState =
  | { mode: 'closed' }
  | { mode: 'create'; seed?: CreateRoutineInput; key: string }
  | { mode: 'edit'; routineId: string }

export function RoutinesView(): React.JSX.Element {
  const routines = useJotStore((s) => s.routines)
  const toggleRoutineActive = useJotStore((s) => s.toggleRoutineActive)
  const deleteRoutine = useJotStore((s) => s.deleteRoutine)

  const [editorState, setEditorState] = useState<EditorState>({ mode: 'closed' })

  const todayKey = getTodayKey()

  const { activeRoutines, pausedRoutines } = useMemo(() => {
    return {
      activeRoutines: routines.filter((r) => r.active),
      pausedRoutines: routines.filter((r) => !r.active)
    }
  }, [routines])

  const editingRoutine =
    editorState.mode === 'edit'
      ? (routines.find((r) => r.id === editorState.routineId) ?? null)
      : null

  const openCreate = (seed?: CreateRoutineInput): void => {
    setEditorState({
      mode: 'create',
      seed,
      key: `create-${Date.now()}`
    })
  }

  return (
    <div
      className="flex flex-1 h-full min-w-0 overflow-hidden"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    >
      {/* Main Routines List Column */}
      <div className="flex flex-col flex-1 h-full min-w-0 overflow-hidden">
        {/* Header */}
        <div
          className="flex items-center justify-between px-7 py-5 shrink-0"
          style={{ borderBottom: '1px solid var(--border-subtle)' }}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <h1
                className="font-display font-bold text-[22px] tracking-tight leading-none"
                style={{ color: 'var(--text-primary)' }}
              >
                Routines
              </h1>
              <span
                className="px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  color: 'var(--text-secondary)',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                {activeRoutines.length} active
              </span>
            </div>
            <p className="text-[12.5px] mt-1.5" style={{ color: 'var(--text-muted)' }}>
              Repeating tasks auto-generated 14 days ahead · missed days auto-skip cleanly
            </p>
          </div>

          <button
            type="button"
            onClick={() => openCreate()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[13px] font-semibold cursor-pointer transition-opacity hover:opacity-90 shrink-0"
            style={{
              backgroundColor: 'var(--accent-coral)',
              color: 'var(--accent-coral-fg)'
            }}
          >
            <Plus size={15} strokeWidth={2.3} />
            New Routine
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-7 py-6">
          <div className="max-w-3xl mx-auto space-y-6">
            {/* Empty State with Quick-Start Templates */}
            {routines.length === 0 ? (
              <div className="space-y-6 py-6">
                <div
                  className="rounded-2xl p-6 text-center"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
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
                    <Repeat size={20} strokeWidth={2} />
                  </div>
                  <h2
                    className="font-display font-bold text-[17px]"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    Build your repeating cadence
                  </h2>
                  <p
                    className="text-[13px] mt-1.5 max-w-md mx-auto leading-relaxed"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    Create daily, weekday, weekly, or monthly routines with reusable checklists and
                    optional time blocks. Jot automatically schedules the next 14 days.
                  </p>
                </div>

                <div>
                  <div
                    className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider mb-3"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <Sparkles size={12} />
                    Quick-start templates
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {STARTER_TEMPLATES.map((tpl) => {
                      const dot = CATEGORY_META[tpl.input.category ?? 'mint'].color
                      return (
                        <button
                          key={tpl.label}
                          type="button"
                          onClick={() => openCreate(tpl.input)}
                          className="text-left p-4 rounded-xl transition-colors cursor-pointer hover:bg-[var(--bg-hover)]"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            border: '1px solid var(--border-subtle)'
                          }}
                        >
                          <div className="flex items-center gap-2 mb-1.5">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: dot }}
                            />
                            <span
                              className="text-[13.5px] font-semibold truncate"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {tpl.label}
                            </span>
                          </div>
                          <div className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                            {tpl.description}
                          </div>
                          <div
                            className="text-[11px] mt-2 font-medium"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            {tpl.input.subtasks?.length ?? 0} checklist steps
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </div>
              </div>
            ) : (
              <>
                {/* Active Routines */}
                {activeRoutines.length > 0 && (
                  <section className="space-y-2.5">
                    <div
                      className="text-[11px] font-bold uppercase tracking-wider px-1"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      Active ({activeRoutines.length})
                    </div>
                    {activeRoutines.map((routine) => (
                      <RoutineCard
                        key={routine.id}
                        routine={routine}
                        todayKey={todayKey}
                        isSelected={
                          editorState.mode === 'edit' && editorState.routineId === routine.id
                        }
                        onEdit={() => setEditorState({ mode: 'edit', routineId: routine.id })}
                        onToggleActive={() => void toggleRoutineActive(routine.id)}
                        onDelete={() => {
                          if (editorState.mode === 'edit' && editorState.routineId === routine.id) {
                            setEditorState({ mode: 'closed' })
                          }
                          void deleteRoutine(routine.id)
                        }}
                      />
                    ))}
                  </section>
                )}

                {/* Paused Routines */}
                {pausedRoutines.length > 0 && (
                  <section className="space-y-2.5 pt-2">
                    <div
                      className="text-[11px] font-bold uppercase tracking-wider px-1"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      Paused ({pausedRoutines.length})
                    </div>
                    {pausedRoutines.map((routine) => (
                      <RoutineCard
                        key={routine.id}
                        routine={routine}
                        todayKey={todayKey}
                        isSelected={
                          editorState.mode === 'edit' && editorState.routineId === routine.id
                        }
                        onEdit={() => setEditorState({ mode: 'edit', routineId: routine.id })}
                        onToggleActive={() => void toggleRoutineActive(routine.id)}
                        onDelete={() => {
                          if (editorState.mode === 'edit' && editorState.routineId === routine.id) {
                            setEditorState({ mode: 'closed' })
                          }
                          void deleteRoutine(routine.id)
                        }}
                      />
                    ))}
                  </section>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Right Editor Panel */}
      {editorState.mode !== 'closed' && (
        <RoutineEditorPanel
          key={editorState.mode === 'create' ? editorState.key : `edit-${editorState.routineId}`}
          mode={editorState.mode}
          routine={editingRoutine}
          seed={editorState.mode === 'create' ? editorState.seed : undefined}
          onClose={() => setEditorState({ mode: 'closed' })}
        />
      )}
    </div>
  )
}

interface RoutineCardProps {
  routine: Routine
  todayKey: string
  isSelected: boolean
  onEdit: () => void
  onToggleActive: () => void
  onDelete: () => void
}

function RoutineCard({
  routine,
  todayKey,
  isSelected,
  onEdit,
  onToggleActive,
  onDelete
}: RoutineCardProps): React.JSX.Element {
  const categoryMeta = CATEGORY_META[routine.category]
  const scheduleLabel = formatRecurrenceSummary(routine)
  const time12 = formatTime24To12(routine.default_start_time)
  const nextDate = routine.active ? getNextMatchingDateKey(routine, todayKey) : null

  return (
    <div
      onClick={onEdit}
      className="group relative flex items-start justify-between gap-4 px-4 py-3.5 rounded-xl transition-colors cursor-pointer"
      style={{
        backgroundColor: isSelected ? 'var(--bg-elevated)' : 'var(--bg-surface)',
        border: isSelected ? '1px solid var(--accent-coral)' : '1px solid var(--border-subtle)',
        opacity: routine.active ? 1 : 0.65
      }}
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span
            className="w-2 h-2 rounded-full shrink-0"
            style={{ backgroundColor: categoryMeta.color }}
          />
          <span
            className="text-[14.5px] font-semibold truncate"
            style={{ color: 'var(--text-primary)' }}
          >
            {routine.title}
          </span>
        </div>

        {/* Metadata Pills */}
        <div className="flex flex-wrap items-center gap-1.5 mt-2 pl-4">
          <span
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11.5px] font-semibold"
            style={{
              backgroundColor: 'var(--accent-coral-soft)',
              color: 'var(--accent-coral)'
            }}
          >
            <Repeat size={10.5} strokeWidth={2.2} />
            {scheduleLabel}
          </span>

          {time12 && (
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11.5px] font-medium tabular-nums"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--text-secondary)',
                border: '1px solid var(--border-subtle)'
              }}
            >
              <Clock size={10.5} />
              {time12}
            </span>
          )}

          <span
            className="inline-flex items-center px-2 py-0.5 rounded-md text-[11.5px] font-medium tabular-nums"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              color: 'var(--text-secondary)',
              border: '1px solid var(--border-subtle)'
            }}
          >
            {formatDuration(routine.duration_min)}
          </span>

          {routine.tag && (
            <span
              className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md text-[11.5px] font-medium"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--text-secondary)',
                border: '1px solid var(--border-subtle)'
              }}
            >
              <Hash size={10} />
              {routine.tag}
            </span>
          )}

          {routine.subtasks.length > 0 && (
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11.5px] font-medium tabular-nums"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--text-secondary)',
                border: '1px solid var(--border-subtle)'
              }}
            >
              <CheckSquare size={10.5} />
              {routine.subtasks.length} {routine.subtasks.length === 1 ? 'step' : 'steps'}
            </span>
          )}

          {nextDate && (
            <span
              className="inline-flex items-center gap-1 text-[11.5px] ml-1"
              style={{ color: 'var(--text-muted)' }}
            >
              <Calendar size={10.5} />
              Next: {formatHumanDate(nextDate)}
            </span>
          )}
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          onClick={onToggleActive}
          title={routine.active ? 'Pause routine' : 'Resume routine'}
          className="p-1.5 rounded-lg cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
          style={{ color: 'var(--text-secondary)' }}
        >
          {routine.active ? <Pause size={14} /> : <Play size={14} />}
        </button>
        <button
          type="button"
          onClick={onDelete}
          title="Delete routine"
          className="p-1.5 rounded-lg cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
          style={{ color: 'var(--text-muted)' }}
        >
          <Trash2 size={14} />
        </button>
      </div>
    </div>
  )
}

interface RoutineEditorPanelProps {
  mode: 'create' | 'edit'
  routine: Routine | null
  seed?: CreateRoutineInput
  onClose: () => void
}

function RoutineEditorPanel({
  mode,
  routine,
  seed,
  onClose
}: RoutineEditorPanelProps): React.JSX.Element {
  const createRoutine = useJotStore((s) => s.createRoutine)
  const updateRoutine = useJotStore((s) => s.updateRoutine)
  const deleteRoutine = useJotStore((s) => s.deleteRoutine)

  const todayKey = getTodayKey()
  const todayDow = getDayOfWeekFromKey(todayKey)
  const todayDayNum = parseDateKeyParts(todayKey).day

  const [title, setTitle] = useState(routine?.title ?? seed?.title ?? '')
  const [recurrenceType, setRecurrenceType] = useState<RecurrenceType>(
    routine?.recurrence_type ?? seed?.recurrence_type ?? 'weekly'
  )
  const [interval, setInterval] = useState<number>(routine?.interval ?? seed?.interval ?? 1)
  const [weekdays, setWeekdays] = useState<number[]>(
    routine?.weekdays && routine.weekdays.length > 0
      ? routine.weekdays
      : seed?.weekdays && seed.weekdays.length > 0
        ? seed.weekdays
        : [todayDow]
  )
  const [monthDay, setMonthDay] = useState<number>(
    routine?.month_day ?? seed?.month_day ?? todayDayNum
  )
  const [durationMin, setDurationMin] = useState<number>(
    routine?.duration_min ?? seed?.duration_min ?? 30
  )
  const [defaultStartTime, setDefaultStartTime] = useState<string>(
    routine?.default_start_time ?? seed?.default_start_time ?? ''
  )
  const [timeAnchor, setTimeAnchor] = useState<HTMLElement | null>(null)
  const [category, setCategory] = useState<TaskCategory>(
    routine?.category ?? seed?.category ?? 'mint'
  )
  const [tag, setTag] = useState<string>(routine?.tag ?? seed?.tag ?? '')
  const [subtasks, setSubtasks] = useState<string[]>(routine?.subtasks ?? seed?.subtasks ?? [])
  const [newStep, setNewStep] = useState('')
  const [saving, setSaving] = useState(false)

  const previewRule = useMemo(
    () => ({
      recurrence_type: recurrenceType,
      interval: Math.max(1, interval),
      weekdays: weekdays.length > 0 ? weekdays : [todayDow],
      month_day: monthDay,
      start_date: routine?.start_date ?? todayKey
    }),
    [recurrenceType, interval, weekdays, monthDay, routine?.start_date, todayDow, todayKey]
  )

  const summaryText = formatRecurrenceSummary(previewRule)
  const nextDatePreview = getNextMatchingDateKey(previewRule, todayKey)

  const toggleWeekday = (dow: number): void => {
    setWeekdays((prev) => {
      if (prev.includes(dow)) {
        if (prev.length === 1) return prev // Keep at least one weekday selected
        return prev.filter((d) => d !== dow)
      }
      return [...prev, dow]
    })
  }

  const handleAddStep = (e: React.FormEvent): void => {
    e.preventDefault()
    const trimmed = newStep.trim()
    if (!trimmed) return
    setSubtasks((prev) => [...prev, trimmed])
    setNewStep('')
  }

  const handleSave = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    const cleanTitle = title.trim()
    if (!cleanTitle || saving) return
    setSaving(true)
    try {
      const cleanTag = tag.trim().replace(/^#/, '') || null
      const cleanTime = defaultStartTime.trim() || null
      const cleanWeekdays = recurrenceType === 'weekly' ? weekdays : []
      const cleanMonthDay =
        recurrenceType === 'monthly' ? Math.max(1, Math.min(31, monthDay)) : null

      if (mode === 'edit' && routine) {
        await updateRoutine({
          id: routine.id,
          title: cleanTitle,
          category,
          tag: cleanTag,
          duration_min: durationMin,
          default_start_time: cleanTime,
          subtasks,
          recurrence_type: recurrenceType,
          interval: Math.max(1, interval),
          weekdays: cleanWeekdays,
          month_day: cleanMonthDay
        })
      } else {
        await createRoutine({
          title: cleanTitle,
          category,
          tag: cleanTag,
          duration_min: durationMin,
          default_start_time: cleanTime,
          subtasks,
          recurrence_type: recurrenceType,
          interval: Math.max(1, interval),
          weekdays: cleanWeekdays,
          month_day: cleanMonthDay,
          start_date: todayKey
        })
      }
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <aside
      className="w-[400px] shrink-0 h-full flex flex-col overflow-hidden"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderLeft: '1px solid var(--border-subtle)'
      }}
    >
      {/* Editor Header */}
      <div
        className="flex items-center justify-between px-5 py-4 shrink-0"
        style={{ borderBottom: '1px solid var(--border-subtle)' }}
      >
        <div className="flex items-center gap-2">
          <Repeat size={15} style={{ color: 'var(--accent-coral)' }} />
          <h2
            className="font-display font-bold text-[15px]"
            style={{ color: 'var(--text-primary)' }}
          >
            {mode === 'edit' ? 'Edit Routine' : 'New Routine'}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-lg cursor-pointer hover:bg-[var(--bg-hover)]"
          style={{ color: 'var(--text-muted)' }}
        >
          <X size={16} />
        </button>
      </div>

      {/* Form Body */}
      <form onSubmit={(e) => void handleSave(e)} className="flex-1 flex flex-col min-h-0">
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {/* Title */}
          <div>
            <label
              className="block text-[11px] font-bold uppercase tracking-wider mb-1.5"
              style={{ color: 'var(--text-muted)' }}
            >
              Routine Name
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Weekly Review, Daily Standup..."
              autoFocus
              required
              className="w-full px-3 py-2 rounded-xl text-[14px] font-medium outline-none"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-default)'
              }}
            />
          </div>

          {/* Cadence Selector */}
          <div>
            <label
              className="block text-[11px] font-bold uppercase tracking-wider mb-1.5"
              style={{ color: 'var(--text-muted)' }}
            >
              Repeat Cadence
            </label>
            <div
              className="grid grid-cols-4 gap-1 p-1 rounded-xl"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                border: '1px solid var(--border-subtle)'
              }}
            >
              {(
                [
                  { id: 'daily', label: 'Daily' },
                  { id: 'weekdays', label: 'Weekdays' },
                  { id: 'weekly', label: 'Weekly' },
                  { id: 'monthly', label: 'Monthly' }
                ] as const
              ).map((opt) => {
                const active = recurrenceType === opt.id
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setRecurrenceType(opt.id)}
                    className="py-1.5 rounded-lg text-[12px] font-semibold cursor-pointer transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--accent-coral)' : 'transparent',
                      color: active ? 'var(--accent-coral-fg)' : 'var(--text-secondary)'
                    }}
                  >
                    {opt.label}
                  </button>
                )
              })}
            </div>

            {/* Cadence-specific controls */}
            <div className="mt-3 space-y-2.5">
              {recurrenceType === 'daily' && (
                <div className="flex items-center gap-2 text-[12.5px]">
                  <span style={{ color: 'var(--text-secondary)' }}>Every</span>
                  <input
                    type="number"
                    min={1}
                    max={90}
                    value={interval}
                    onChange={(e) => setInterval(Math.max(1, Number(e.target.value) || 1))}
                    className="w-16 px-2.5 py-1 rounded-lg text-[12.5px] font-semibold text-center outline-none tabular-nums"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      color: 'var(--text-primary)',
                      border: '1px solid var(--border-default)'
                    }}
                  />
                  <span style={{ color: 'var(--text-secondary)' }}>
                    {interval === 1 ? 'day' : 'days'}
                  </span>
                </div>
              )}

              {recurrenceType === 'weekly' && (
                <>
                  <div className="flex items-center justify-between gap-1">
                    {WEEKDAYS_MONDAY_FIRST.map((day) => {
                      const active = weekdays.includes(day.value)
                      return (
                        <button
                          key={day.value}
                          type="button"
                          onClick={() => toggleWeekday(day.value)}
                          title={day.short}
                          className="w-10 h-8 rounded-lg text-[11.5px] font-semibold cursor-pointer transition-colors"
                          style={{
                            backgroundColor: active ? 'var(--accent-coral)' : 'var(--bg-elevated)',
                            color: active ? 'var(--accent-coral-fg)' : 'var(--text-secondary)',
                            border: active
                              ? '1px solid var(--accent-coral)'
                              : '1px solid var(--border-subtle)'
                          }}
                        >
                          {day.short}
                        </button>
                      )
                    })}
                  </div>
                  <div className="flex items-center gap-2 text-[12.5px]">
                    <span style={{ color: 'var(--text-secondary)' }}>Every</span>
                    <input
                      type="number"
                      min={1}
                      max={12}
                      value={interval}
                      onChange={(e) => setInterval(Math.max(1, Number(e.target.value) || 1))}
                      className="w-16 px-2.5 py-1 rounded-lg text-[12.5px] font-semibold text-center outline-none tabular-nums"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        color: 'var(--text-primary)',
                        border: '1px solid var(--border-default)'
                      }}
                    />
                    <span style={{ color: 'var(--text-secondary)' }}>
                      {interval === 1 ? 'week' : 'weeks'}
                    </span>
                  </div>
                </>
              )}

              {recurrenceType === 'monthly' && (
                <div className="flex items-center flex-wrap gap-2 text-[12.5px]">
                  <span style={{ color: 'var(--text-secondary)' }}>Day</span>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    value={monthDay}
                    onChange={(e) =>
                      setMonthDay(Math.max(1, Math.min(31, Number(e.target.value) || 1)))
                    }
                    className="w-16 px-2.5 py-1 rounded-lg text-[12.5px] font-semibold text-center outline-none tabular-nums"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      color: 'var(--text-primary)',
                      border: '1px solid var(--border-default)'
                    }}
                  />
                  <span style={{ color: 'var(--text-secondary)' }}>every</span>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={interval}
                    onChange={(e) => setInterval(Math.max(1, Number(e.target.value) || 1))}
                    className="w-14 px-2 py-1 rounded-lg text-[12.5px] font-semibold text-center outline-none tabular-nums"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      color: 'var(--text-primary)',
                      border: '1px solid var(--border-default)'
                    }}
                  />
                  <span style={{ color: 'var(--text-secondary)' }}>
                    {interval === 1 ? 'month' : 'months'}
                  </span>
                </div>
              )}

              {/* Live preview badge */}
              <div
                className="flex items-center justify-between px-3 py-2 rounded-lg text-[12px]"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {summaryText}
                </span>
                {nextDatePreview && (
                  <span style={{ color: 'var(--text-muted)' }}>
                    Next: {formatHumanDate(nextDatePreview)}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Duration & Optional Time Slot */}
          <div className="space-y-3">
            <div>
              <label
                className="block text-[11px] font-bold uppercase tracking-wider mb-1.5"
                style={{ color: 'var(--text-muted)' }}
              >
                Duration
              </label>
              <div className="flex flex-wrap gap-1.5">
                {DURATION_PRESETS.map((mins) => {
                  const active = durationMin === mins
                  return (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setDurationMin(mins)}
                      className="px-2.5 py-1 rounded-lg text-[12px] font-semibold tabular-nums cursor-pointer"
                      style={{
                        backgroundColor: active ? 'var(--accent-coral)' : 'var(--bg-elevated)',
                        color: active ? 'var(--accent-coral-fg)' : 'var(--text-secondary)',
                        border: active
                          ? '1px solid var(--accent-coral)'
                          : '1px solid var(--border-subtle)'
                      }}
                    >
                      {formatDuration(mins)}
                    </button>
                  )
                })}
              </div>
            </div>

            <div>
              <label
                className="block text-[11px] font-bold uppercase tracking-wider mb-1.5"
                style={{ color: 'var(--text-muted)' }}
              >
                Default Time Block (Optional)
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={(e) => setTimeAnchor((prev) => (prev ? null : e.currentTarget))}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-[13px] font-medium tabular-nums cursor-pointer transition-colors hover:bg-[var(--bg-active)]"
                  style={{
                    backgroundColor: timeAnchor ? 'var(--bg-active)' : 'var(--bg-elevated)',
                    color: defaultStartTime ? 'var(--text-primary)' : 'var(--text-muted)',
                    border: '1px solid var(--border-subtle)'
                  }}
                >
                  <Clock size={13.5} style={{ color: 'var(--text-muted)' }} />
                  {defaultStartTime ? formatTime24To12(defaultStartTime) : 'Select time'}
                </button>
                <TimePickerPopover
                  open={Boolean(timeAnchor)}
                  anchorEl={timeAnchor}
                  onClose={() => setTimeAnchor(null)}
                  value={defaultStartTime}
                  clearLabel="Clear time"
                  onChangeTime={(hhmm) => setDefaultStartTime(hhmm ?? '')}
                />
                {defaultStartTime ? (
                  <button
                    type="button"
                    onClick={() => setDefaultStartTime('')}
                    className="px-2.5 py-1.5 rounded-lg text-[12px] font-medium cursor-pointer hover:bg-[var(--bg-hover)]"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Clear time
                  </button>
                ) : (
                  <span className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                    Leave blank to add as unscheduled daily task
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Category & Tag */}
          <div className="space-y-3">
            <div>
              <label
                className="block text-[11px] font-bold uppercase tracking-wider mb-1.5"
                style={{ color: 'var(--text-muted)' }}
              >
                Category
              </label>
              <div className="flex flex-wrap gap-1.5">
                {CATEGORIES.map((cat) => {
                  const meta = CATEGORY_META[cat]
                  const active = category === cat
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[12px] font-medium cursor-pointer"
                      style={{
                        backgroundColor: active ? 'var(--bg-active)' : 'var(--bg-elevated)',
                        color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                        border: active
                          ? '1px solid var(--accent-coral)'
                          : '1px solid var(--border-subtle)'
                      }}
                    >
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: meta.color }}
                      />
                      {meta.shortLabel}
                    </button>
                  )
                })}
              </div>
            </div>

            <div>
              <label
                className="block text-[11px] font-bold uppercase tracking-wider mb-1.5"
                style={{ color: 'var(--text-muted)' }}
              >
                Tag (Optional)
              </label>
              <input
                type="text"
                value={tag}
                onChange={(e) => setTag(e.target.value)}
                placeholder="e.g. review, health, admin"
                className="w-full px-3 py-1.5 rounded-xl text-[13px] outline-none"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-default)'
                }}
              />
            </div>
          </div>

          {/* Reusable Subtask Checklist */}
          <div>
            <label
              className="block text-[11px] font-bold uppercase tracking-wider mb-1.5"
              style={{ color: 'var(--text-muted)' }}
            >
              Reusable Checklist ({subtasks.length})
            </label>
            <p className="text-[11.5px] mb-2" style={{ color: 'var(--text-muted)' }}>
              Each occurrence spawns a fresh unchecked copy of these steps.
            </p>
            {subtasks.length > 0 && (
              <div className="space-y-1.5 mb-2">
                {subtasks.map((step, idx) => (
                  <div
                    key={`${step}-${idx}`}
                    className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg text-[12.5px]"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      color: 'var(--text-primary)',
                      border: '1px solid var(--border-subtle)'
                    }}
                  >
                    <span className="truncate">{step}</span>
                    <button
                      type="button"
                      onClick={() => setSubtasks((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-0.5 rounded cursor-pointer hover:bg-[var(--bg-hover)]"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <X size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={newStep}
                onChange={(e) => setNewStep(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    handleAddStep(e)
                  }
                }}
                placeholder="Add checklist step..."
                className="flex-1 px-3 py-1.5 rounded-xl text-[12.5px] outline-none"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-default)'
                }}
              />
              <button
                type="button"
                onClick={(e) => handleAddStep(e)}
                className="px-3 py-1.5 rounded-xl text-[12px] font-semibold cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-default)'
                }}
              >
                Add
              </button>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div
          className="flex items-center justify-between px-5 py-3.5 shrink-0"
          style={{ borderTop: '1px solid var(--border-subtle)' }}
        >
          {mode === 'edit' && routine ? (
            <button
              type="button"
              onClick={() => {
                void deleteRoutine(routine.id)
                onClose()
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12.5px] font-medium cursor-pointer hover:bg-[var(--bg-hover)]"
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
              className="px-3 py-1.5 rounded-xl text-[12.5px] font-semibold cursor-pointer hover:bg-[var(--bg-hover)]"
              style={{ color: 'var(--text-secondary)' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!title.trim() || saving}
              className="px-4 py-1.5 rounded-xl text-[12.5px] font-semibold cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: 'var(--accent-coral)',
                color: 'var(--accent-coral-fg)'
              }}
            >
              {mode === 'edit' ? 'Save Changes' : 'Create Routine'}
            </button>
          </div>
        </div>
      </form>
    </aside>
  )
}
