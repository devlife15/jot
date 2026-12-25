import { Clock } from 'lucide-react'
import { useJotStore } from '@renderer/store/useJotStore'
import { formatDuration } from '@renderer/utils/dateUtils'

export function DragGhost(): React.JSX.Element | null {
  const draggingTask = useJotStore((s) => s.draggingTask)
  if (!draggingTask) return null

  const { task, pointerX, pointerY } = draggingTask
  const blockCategory = task.category ?? 'mint'
  const bgColor = `var(--block-${blockCategory}-bg)`

  return (
    <div
      className="fixed z-[70] pointer-events-none rounded-lg px-3 py-2 flex items-center justify-between gap-3 w-[230px]"
      style={{
        left: pointerX + 12,
        top: pointerY - 18,
        backgroundColor: 'var(--bg-elevated)',
        backgroundImage: `linear-gradient(0deg, ${bgColor}, ${bgColor})`,
        border: '1px solid var(--border-strong)',
        boxShadow: 'var(--shadow-ghost)'
      }}
    >
      <span className="text-[13px] font-medium truncate" style={{ color: 'var(--text-primary)' }}>
        {task.title}
      </span>
      <span
        className="inline-flex items-center gap-1 text-[11px] font-medium tabular-nums shrink-0"
        style={{ color: 'var(--text-secondary)' }}
      >
        <Clock size={10} />
        {formatDuration(task.duration_min ?? 30)}
      </span>
    </div>
  )
}
