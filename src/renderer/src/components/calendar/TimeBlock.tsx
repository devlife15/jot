import { Repeat } from 'lucide-react'
import type { Task } from '@shared/types'
import { HandDrawnStrike, TaskCheckbox } from '@renderer/components/tasks/HandDrawnStrike'
import { formatDuration, formatTimeRange } from '@renderer/utils/dateUtils'
import { HOUR_HEIGHT } from './CurrentTimeLine'

interface TimeBlockProps {
  task: Task
  startMinutes: number
  durationMin: number
  columnIndex: number
  totalColumns: number
  isSelected: boolean
  isBeingManipulated: boolean
  isResizing?: boolean
  onSelect: () => void
  onToggleDone: () => void
  onStartMove: (e: React.PointerEvent<HTMLDivElement>) => void
  onStartResize: (e: React.PointerEvent<HTMLDivElement>) => void
}

export function TimeBlock({
  task,
  startMinutes,
  durationMin,
  columnIndex,
  totalColumns,
  isSelected,
  isBeingManipulated,
  isResizing = false,
  onSelect,
  onToggleDone,
  onStartMove,
  onStartResize
}: TimeBlockProps): React.JSX.Element {
  const top = (startMinutes / 60) * HOUR_HEIGHT
  const height = Math.max(22, (durationMin / 60) * HOUR_HEIGHT - 2)
  const isCompact = durationMin <= 30
  const isMedium = durationMin > 30 && durationMin < 60
  const isDone = task.status === 'done'

  const widthPct = 100 / Math.max(1, totalColumns)
  const leftPct = columnIndex * widthPct

  const blockCategory = task.category ?? 'mint'
  const borderVar = task.is_external_gcal
    ? 'var(--block-gcal-border)'
    : `var(--block-${blockCategory}-border)`
  const bgVar = task.is_external_gcal ? 'var(--block-gcal-bg)' : `var(--block-${blockCategory}-bg)`

  const startIso = task.scheduled_start
  const endIso =
    isResizing && startIso
      ? new Date(new Date(startIso).getTime() + durationMin * 60_000).toISOString()
      : task.scheduled_end

  return (
    <div
      onPointerDown={onStartMove}
      onClick={(e) => {
        e.stopPropagation()
        onSelect()
      }}
      onDoubleClick={(e) => e.stopPropagation()}
      className="group absolute rounded-lg overflow-hidden select-none transition-shadow"
      style={{
        top: `${top + 1}px`,
        height: `${height}px`,
        left: `calc(${leftPct}% + 3px)`,
        width: `calc(${widthPct}% - 6px)`,
        backgroundColor: bgVar,
        border: task.is_external_gcal ? `1px dashed ${borderVar}` : `1px solid ${borderVar}`,
        outline: isResizing
          ? `1.5px solid var(--block-${blockCategory}-dot)`
          : isSelected
            ? `1.5px solid var(--accent-coral)`
            : 'none',
        boxShadow: isResizing ? 'var(--shadow-ghost)' : 'none',
        zIndex: isResizing ? 40 : isBeingManipulated ? 35 : isSelected ? 25 : 15,
        opacity: isResizing ? 1 : isBeingManipulated ? 0.38 : isDone ? 0.72 : 1,
        cursor: isResizing ? 'ns-resize' : task.is_external_gcal ? 'pointer' : 'grab'
      }}
    >
      <div
        className={`h-full w-full px-2 flex ${
          isCompact
            ? 'items-center gap-1.5 py-0.5'
            : isMedium
              ? 'flex-col justify-center py-1 gap-0.5'
              : 'flex-col justify-start pt-1.5 pb-2 gap-0.5'
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0 w-full">
          {!task.is_external_gcal && (
            <TaskCheckbox checked={isDone} onToggle={onToggleDone} size="sm" />
          )}
          <div
            className={`text-[13px] font-medium min-w-0 flex-1 truncate ${
              isMedium ? 'leading-[1.15]' : 'leading-tight'
            }`}
          >
            <HandDrawnStrike text={task.title} checked={isDone} truncate />
          </div>
          {task.routine_id && (
            <span title="Repeating routine" className="shrink-0 opacity-70">
              <Repeat size={10.5} strokeWidth={2.2} style={{ color: 'var(--text-secondary)' }} />
            </span>
          )}
          {isCompact && (
            <span
              className="text-[11px] font-medium tabular-nums shrink-0"
              style={{ color: 'var(--text-secondary)' }}
            >
              {formatDuration(durationMin)}
            </span>
          )}
        </div>

        {!isCompact && startIso && endIso && (
          <div
            className={`font-medium tabular-nums truncate ${
              isMedium ? 'text-[10.5px] leading-none' : 'text-[11px] leading-tight'
            } ${task.is_external_gcal ? '' : 'pl-[21px]'}`}
            style={{ color: 'var(--text-secondary)' }}
          >
            {formatTimeRange(startIso, endIso)} · {formatDuration(durationMin)}
          </div>
        )}
      </div>

      {/* Bottom 15-min Resize Handle */}
      {!task.is_external_gcal && (
        <div
          onPointerDown={(e) => {
            e.stopPropagation()
            onStartResize(e)
          }}
          onClick={(e) => e.stopPropagation()}
          title="Drag to resize duration"
          className="absolute bottom-0 left-0 right-0 h-[8px] cursor-ns-resize flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
        >
          <span
            className="w-7 h-[3px] rounded-full"
            style={{ backgroundColor: `var(--block-${blockCategory}-dot)`, opacity: 0.7 }}
          />
        </div>
      )}
    </div>
  )
}
