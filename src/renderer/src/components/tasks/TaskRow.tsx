import { useRef } from 'react'
import { Calendar, CalendarArrowUp, CheckSquare, Clock, GripVertical, Repeat } from 'lucide-react'
import { CATEGORY_META, type Task } from '@shared/types'
import { useJotStore } from '@renderer/store/useJotStore'
import {
  addDaysToKey,
  diffDaysBetweenKeys,
  formatDateSpan,
  formatDuration,
  formatTimeShort,
  getTaskSpanInfo,
  getTodayKey,
  isMultiDayTask
} from '@renderer/utils/dateUtils'
import { HandDrawnStrike, TaskCheckbox } from './HandDrawnStrike'

interface TaskRowProps {
  task: Task
  showMoveToToday?: boolean
  contextDate?: string
}

export function TaskRow({
  task,
  showMoveToToday = false,
  contextDate
}: TaskRowProps): React.JSX.Element {
  const selectedTaskId = useJotStore((s) => s.selectedTaskId)
  const projects = useJotStore((s) => s.projects)
  const selectTask = useJotStore((s) => s.selectTask)
  const toggleTaskStatus = useJotStore((s) => s.toggleTaskStatus)
  const updateTask = useJotStore((s) => s.updateTask)
  const startDraggingTask = useJotStore((s) => s.startDraggingTask)
  const showToast = useJotStore((s) => s.showToast)

  const pointerStartRef = useRef<{ x: number; y: number } | null>(null)
  const didDragRef = useRef(false)

  const isSelected = selectedTaskId === task.id
  const isDone = task.status === 'done'
  const categoryColor = task.category ? (CATEGORY_META[task.category]?.color ?? '#14B8A6') : null
  const linkedProject = task.project_id
    ? (projects.find((p) => p.id === task.project_id) ?? null)
    : null
  const completedSubtasks = task.subtasks.filter((st) => st.done).length
  const totalSubtasks = task.subtasks.length
  const isMultiDay = isMultiDayTask(task)
  const spanInfo = contextDate ? getTaskSpanInfo(task, contextDate) : null
  const hasMetadata = Boolean(
    task.duration_min ||
    task.tag ||
    task.category ||
    linkedProject ||
    isMultiDay ||
    task.scheduled_start ||
    totalSubtasks > 0 ||
    task.routine_id
  )

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (e.button !== 0) return
    const target = e.target as HTMLElement
    if (target.closest('button')) return

    pointerStartRef.current = { x: e.clientX, y: e.clientY }
    didDragRef.current = false

    const onPointerMove = (moveEvent: PointerEvent): void => {
      if (!pointerStartRef.current) return
      const dx = moveEvent.clientX - pointerStartRef.current.x
      const dy = moveEvent.clientY - pointerStartRef.current.y
      if (!didDragRef.current && Math.hypot(dx, dy) > 6) {
        didDragRef.current = true
        document.body.classList.add('jot-dragging')
        startDraggingTask(task, moveEvent.clientX, moveEvent.clientY)
      }
    }

    const cleanup = (): void => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', cleanup)
      window.removeEventListener('pointercancel', cleanup)
      pointerStartRef.current = null
    }

    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', cleanup)
    window.addEventListener('pointercancel', cleanup)
  }

  const handleClick = (): void => {
    if (didDragRef.current) {
      didDragRef.current = false
      return
    }
    selectTask(task.id)
  }

  const handleMoveToToday = (e: React.MouseEvent): void => {
    e.stopPropagation()
    const today = getTodayKey()
    const nextEndDate =
      isMultiDay && task.due_date && task.end_date
        ? addDaysToKey(today, diffDaysBetweenKeys(task.due_date, task.end_date))
        : null
    void updateTask({
      id: task.id,
      due_date: today,
      end_date: nextEndDate,
      scheduled_start: null,
      scheduled_end: null
    })
    showToast('Moved to Today')
  }

  return (
    <div
      onPointerDown={handlePointerDown}
      onClick={handleClick}
      className="group relative flex items-start gap-2.5 px-3 py-2.5 rounded-xl transition-colors cursor-pointer select-none"
      style={{
        backgroundColor: isSelected ? 'var(--bg-elevated)' : 'transparent'
      }}
    >
      {/* Active Row Indicator (2px vertical coral edge bar) */}
      {isSelected && (
        <span
          className="absolute right-0 top-2 bottom-2 w-[2px] rounded-l-full"
          style={{ backgroundColor: 'var(--accent-coral)' }}
        />
      )}

      {/* Subtle hover background when not selected */}
      {!isSelected && (
        <span
          className="pointer-events-none absolute inset-0 rounded-xl opacity-0 group-hover:opacity-100 transition-opacity"
          style={{ backgroundColor: 'var(--bg-hover)' }}
        />
      )}

      <div className="relative z-10 mt-0.5 flex items-center">
        <TaskCheckbox checked={isDone} onToggle={() => void toggleTaskStatus(task.id)} />
      </div>

      <div className="relative z-10 flex-1 min-w-0">
        <div className="text-[14px] font-medium leading-snug pr-4">
          <HandDrawnStrike text={task.title} checked={isDone} />
        </div>

        {/* Metadata Pills (only shown when explicitly set) */}
        {hasMetadata && (
          <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
            {/* Duration Pill */}
            {task.duration_min !== null && (
              <span
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[11px] font-medium tabular-nums"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  color: 'var(--text-secondary)',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                <Clock size={10} strokeWidth={2} />
                {formatDuration(task.duration_min)}
              </span>
            )}

            {/* Category / Tag Pill */}
            {(task.tag || task.category) && (
              <span
                className="inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded-md text-[11px] font-medium"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  color: 'var(--text-secondary)',
                  border: '1px solid var(--border-subtle)'
                }}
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

            {/* Project Badge */}
            {linkedProject && (
              <span
                className="inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded-md text-[11px] font-medium max-w-[130px]"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  color: 'var(--text-secondary)',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: linkedProject.color }}
                />
                <span className="truncate">{linkedProject.name}</span>
              </span>
            )}

            {/* Multi-Day Span Badge */}
            {isMultiDay && task.due_date && task.end_date && (
              <span
                title={formatDateSpan(task.due_date, task.end_date)}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[11px] font-medium tabular-nums"
                style={{
                  backgroundColor: 'var(--accent-coral-soft)',
                  color: 'var(--accent-coral)'
                }}
              >
                <Calendar size={10} />
                {spanInfo
                  ? `Day ${spanInfo.dayIndex}/${spanInfo.totalDays}`
                  : formatDateSpan(task.due_date, task.end_date)}
              </span>
            )}

            {/* Scheduled Time Pill */}
            {task.scheduled_start && (
              <span
                className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[11px] font-medium tabular-nums"
                style={{
                  backgroundColor: 'var(--accent-coral-soft)',
                  color: 'var(--accent-coral)'
                }}
              >
                {formatTimeShort(task.scheduled_start)}
              </span>
            )}

            {/* Subtasks Pill */}
            {totalSubtasks > 0 && (
              <span
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[11px] font-medium tabular-nums"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  color: 'var(--text-secondary)',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                <CheckSquare size={10} />
                {completedSubtasks}/{totalSubtasks}
              </span>
            )}

            {/* Routine Indicator */}
            {task.routine_id && (
              <span
                title="Repeating routine"
                className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[11px]"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  color: 'var(--text-muted)',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                <Repeat size={10} strokeWidth={2.1} />
              </span>
            )}
          </div>
        )}
      </div>

      {/* Hover Right Controls */}
      <div className="relative z-10 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0 mt-0.5">
        {showMoveToToday && !isDone && (
          <button
            type="button"
            onClick={handleMoveToToday}
            title="Move to Today"
            className="p-1 rounded-md cursor-pointer hover:bg-[var(--bg-active)]"
            style={{ color: 'var(--text-secondary)' }}
          >
            <CalendarArrowUp size={13} />
          </button>
        )}
        <span
          title="Drag onto calendar to schedule"
          className="p-0.5 cursor-grab"
          style={{ color: 'var(--text-muted)' }}
        >
          <GripVertical size={13} />
        </span>
      </div>
    </div>
  )
}
