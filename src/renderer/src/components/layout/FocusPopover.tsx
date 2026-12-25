import { useMemo, useState } from 'react'
import { Check, Pause, Play, Plus, Square, Timer, X } from 'lucide-react'
import { useJotStore } from '@renderer/store/useJotStore'
import { formatDateKey, formatDuration, getTodayKey } from '@renderer/utils/dateUtils'
import { playPencilCheck } from '@renderer/utils/sound'

const PRESET_DURATIONS = [15, 25, 45, 60]

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, seconds)
  const m = Math.floor(safe / 60)
  const s = safe % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export function FocusPopover(): React.JSX.Element | null {
  const open = useJotStore((s) => s.focusPopoverOpen)
  const setOpen = useJotStore((s) => s.setFocusPopoverOpen)
  const focusState = useJotStore((s) => s.focusState)
  const tasks = useJotStore((s) => s.tasks)
  const startFocus = useJotStore((s) => s.startFocus)
  const toggleFocusPause = useJotStore((s) => s.toggleFocusPause)
  const addFocusMinutes = useJotStore((s) => s.addFocusMinutes)
  const stopFocus = useJotStore((s) => s.stopFocus)
  const toggleTaskStatus = useJotStore((s) => s.toggleTaskStatus)
  const showToast = useJotStore((s) => s.showToast)

  const [selectedMinutes, setSelectedMinutes] = useState(25)
  const [customTitle, setCustomTitle] = useState('')

  const todayKey = getTodayKey()
  const todayOpenTasks = useMemo(
    () =>
      tasks
        .filter((t) => {
          if (t.is_external_gcal || t.status === 'done') return false
          const effective = t.scheduled_start
            ? formatDateKey(new Date(t.scheduled_start))
            : t.due_date
          return effective === todayKey
        })
        .slice(0, 4),
    [tasks, todayKey]
  )

  const progressPct =
    focusState.active && focusState.totalSeconds > 0
      ? Math.min(
          100,
          Math.max(0, (1 - focusState.remainingSeconds / focusState.totalSeconds) * 100)
        )
      : 0

  // Compact floating pill when a focus session is active & popover is collapsed
  if (!open) {
    if (!focusState.active) return null
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="Open Focus Timer"
        className="fixed bottom-4 left-[70px] z-40 flex items-center gap-2.5 px-3 py-2 rounded-full cursor-pointer transition-transform active:scale-95 animate-modal-in"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          border: '1px solid var(--border-strong)',
          boxShadow: 'var(--shadow-ghost)'
        }}
      >
        <span
          className={`w-2 h-2 rounded-full shrink-0 ${focusState.paused ? '' : 'animate-pulse'}`}
          style={{ backgroundColor: focusState.paused ? '#F59E0B' : 'var(--accent-coral)' }}
        />
        <span className="text-xs font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
          {formatCountdown(focusState.remainingSeconds)}
        </span>
        <span className="text-xs max-w-[140px] truncate" style={{ color: 'var(--text-secondary)' }}>
          {focusState.title}
        </span>
      </button>
    )
  }

  const handleCompleteAndStop = async (): Promise<void> => {
    if (focusState.taskId) {
      playPencilCheck()
      await toggleTaskStatus(focusState.taskId)
      showToast('Task completed!')
    }
    await stopFocus()
  }

  return (
    <div
      className="fixed bottom-4 left-[70px] z-50 w-[316px] rounded-2xl overflow-hidden animate-modal-in select-none"
      style={{
        backgroundColor: 'var(--bg-elevated)',
        border: '1px solid var(--border-strong)',
        boxShadow: 'var(--shadow-modal)'
      }}
    >
      {/* Header */}
      <div
        className="flex items-center justify-between px-4 py-3"
        style={{ borderBottom: '1px solid var(--border-subtle)' }}
      >
        <div className="flex items-center gap-2">
          <Timer size={14} style={{ color: 'var(--accent-coral)' }} />
          <span className="font-display font-bold text-sm" style={{ color: 'var(--text-primary)' }}>
            Focus Mode
          </span>
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="w-6 h-6 rounded-md flex items-center justify-center cursor-pointer hover:bg-[var(--bg-hover)]"
          style={{ color: 'var(--text-muted)' }}
        >
          <X size={14} />
        </button>
      </div>

      {focusState.active ? (
        <div className="p-4 space-y-4">
          <div className="text-center space-y-1">
            <div
              className="font-display font-extrabold text-[40px] leading-none tabular-nums tracking-[-0.03em]"
              style={{ color: 'var(--text-primary)' }}
            >
              {formatCountdown(focusState.remainingSeconds)}
            </div>
            <div
              className="text-xs font-medium truncate px-2"
              style={{ color: 'var(--text-secondary)' }}
            >
              {focusState.title}
            </div>
          </div>

          {/* Progress Bar */}
          <div
            className="w-full h-1.5 rounded-full overflow-hidden"
            style={{ backgroundColor: 'var(--bg-canvas)' }}
          >
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${progressPct}%`,
                backgroundColor: 'var(--accent-coral)'
              }}
            />
          </div>

          {/* Controls */}
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => void toggleFocusPause()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: 'var(--accent-coral)',
                color: 'var(--accent-coral-fg)'
              }}
            >
              {focusState.paused ? <Play size={12} /> : <Pause size={12} />}
              {focusState.paused ? 'Resume' : 'Pause'}
            </button>

            <button
              type="button"
              onClick={() => void addFocusMinutes(5)}
              title="Add 5 minutes"
              className="inline-flex items-center gap-0.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold tabular-nums cursor-pointer hover:bg-[var(--bg-hover)]"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--text-secondary)',
                border: '1px solid var(--border-subtle)'
              }}
            >
              <Plus size={11} />
              5m
            </button>

            {focusState.taskId && (
              <button
                type="button"
                onClick={() => void handleCompleteAndStop()}
                title="Complete task & stop timer"
                className="w-8 h-8 rounded-xl flex items-center justify-center cursor-pointer hover:bg-[var(--bg-hover)]"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  color: '#10B981',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                <Check size={14} />
              </button>
            )}

            <button
              type="button"
              onClick={() => void stopFocus()}
              title="Stop focus session"
              className="w-8 h-8 rounded-xl flex items-center justify-center cursor-pointer hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--text-muted)',
                border: '1px solid var(--border-subtle)'
              }}
            >
              <Square size={12} />
            </button>
          </div>
        </div>
      ) : (
        <div className="p-4 space-y-3.5">
          {/* Quick Custom Session */}
          <div className="space-y-2">
            <input
              type="text"
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder="What are you focusing on?"
              className="w-full px-3 py-1.5 rounded-lg text-xs outline-none placeholder:text-[var(--text-muted)]"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-subtle)'
              }}
            />

            <div className="flex items-center gap-1.5">
              {PRESET_DURATIONS.map((m) => {
                const active = selectedMinutes === m
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setSelectedMinutes(m)}
                    className="flex-1 py-1 rounded-lg text-[11px] font-semibold tabular-nums cursor-pointer"
                    style={{
                      backgroundColor: active ? 'var(--accent-coral-soft)' : 'var(--bg-canvas)',
                      color: active ? 'var(--accent-coral)' : 'var(--text-secondary)',
                      border: active
                        ? '1px solid var(--accent-coral)'
                        : '1px solid var(--border-subtle)'
                    }}
                  >
                    {m}m
                  </button>
                )
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                void startFocus({
                  taskId: null,
                  title: customTitle.trim() || 'Deep Focus',
                  durationMin: selectedMinutes
                })
                setCustomTitle('')
              }}
              className="w-full py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-opacity hover:opacity-90"
              style={{
                backgroundColor: 'var(--accent-coral)',
                color: 'var(--accent-coral-fg)'
              }}
            >
              <Play size={12} />
              Start {selectedMinutes}m Focus
            </button>
          </div>

          {/* Quick-Start from Today's Tasks */}
          {todayOpenTasks.length > 0 && (
            <div
              className="pt-2.5 space-y-1"
              style={{ borderTop: '1px solid var(--border-subtle)' }}
            >
              <div
                className="text-[10.5px] font-semibold uppercase tracking-wider px-1"
                style={{ color: 'var(--text-muted)' }}
              >
                Or focus on a task
              </div>
              {todayOpenTasks.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() =>
                    void startFocus({
                      taskId: t.id,
                      title: t.title,
                      durationMin: t.duration_min ?? 25
                    })
                  }
                  className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-left cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
                >
                  <span
                    className="text-xs font-medium truncate"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {t.title}
                  </span>
                  <span
                    className="text-[11px] tabular-nums shrink-0"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {formatDuration(t.duration_min ?? 25)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
