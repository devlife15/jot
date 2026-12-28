import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import type { CalendarViewMode, Task, TaskCategory } from '@shared/types'
import { useJotStore } from '@renderer/store/useJotStore'
import {
  createScheduledRange,
  diffDaysBetweenKeys,
  formatDateKey,
  formatDateSpan,
  formatDuration,
  formatHourLabel,
  formatMinutesLabel,
  formatMonthYear,
  formatWeekdayShort,
  getCalendarDays,
  getTodayKey,
  isMultiDayTask,
  minutesFromMidnight,
  snapMinutesTo15
} from '@renderer/utils/dateUtils'
import { parseQuickTaskInput } from '@renderer/utils/taskParser'
import {
  CurrentTimeGutterPill,
  CurrentTimeLine,
  HOUR_HEIGHT
} from '@renderer/components/calendar/CurrentTimeLine'
import { TimeBlock } from '@renderer/components/calendar/TimeBlock'
import { HandDrawnStrike, TaskCheckbox } from '@renderer/components/tasks/HandDrawnStrike'

const HOURS = Array.from({ length: 24 }, (_, i) => i)
const TOTAL_GRID_HEIGHT = 24 * HOUR_HEIGHT

interface PositionedBlock {
  task: Task
  startMinutes: number
  durationMin: number
  columnIndex: number
  totalColumns: number
}

interface PreviewSlot {
  mode: 'drop' | 'move' | 'resize'
  taskId: string | null
  title: string
  category: TaskCategory
  dateKey: string
  startMinutes: number
  durationMin: number
}

interface QuickCreateSlot {
  dateKey: string
  startMinutes: number
}

function computeOverlapLayout(tasks: Task[]): PositionedBlock[] {
  const items = tasks
    .filter((t) => t.scheduled_start && t.scheduled_end)
    .map((task) => {
      const startMinutes = minutesFromMidnight(task.scheduled_start as string)
      const endMinutes = Math.max(
        startMinutes + 15,
        minutesFromMidnight(task.scheduled_end as string) ||
          startMinutes + (task.duration_min ?? 30)
      )
      const durationMin = Math.max(15, endMinutes - startMinutes)
      return { task, startMinutes, endMinutes, durationMin }
    })
    .sort((a, b) => a.startMinutes - b.startMinutes || b.durationMin - a.durationMin)

  const result: PositionedBlock[] = []
  let cluster: typeof items = []
  let clusterEnd = -1

  const flushCluster = (): void => {
    if (cluster.length === 0) return
    const colEnds: number[] = []
    const assignments: Array<{ item: (typeof items)[number]; col: number }> = []

    for (const item of cluster) {
      let col = colEnds.findIndex((end) => end <= item.startMinutes)
      if (col === -1) {
        col = colEnds.length
        colEnds.push(item.endMinutes)
      } else {
        colEnds[col] = item.endMinutes
      }
      assignments.push({ item, col })
    }

    const totalColumns = colEnds.length
    for (const { item, col } of assignments) {
      result.push({
        task: item.task,
        startMinutes: item.startMinutes,
        durationMin: item.durationMin,
        columnIndex: col,
        totalColumns
      })
    }
    cluster = []
    clusterEnd = -1
  }

  for (const item of items) {
    if (cluster.length === 0 || item.startMinutes < clusterEnd) {
      cluster.push(item)
      clusterEnd = Math.max(clusterEnd, item.endMinutes)
    } else {
      flushCluster()
      cluster.push(item)
      clusterEnd = item.endMinutes
    }
  }
  flushCluster()

  return result
}

export function CalendarGrid(): React.JSX.Element {
  const anchorDate = useJotStore((s) => s.anchorDate)
  const calendarView = useJotStore((s) => s.settings.calendar_view)
  const sidebarOpen = useJotStore((s) => s.sidebarOpen)
  const tasks = useJotStore((s) => s.tasks)
  const selectedTaskId = useJotStore((s) => s.selectedTaskId)
  const draggingTask = useJotStore((s) => s.draggingTask)

  const toggleSidebar = useJotStore((s) => s.toggleSidebar)
  const setCalendarView = useJotStore((s) => s.setCalendarView)
  const setAnchorDate = useJotStore((s) => s.setAnchorDate)
  const jumpToToday = useJotStore((s) => s.jumpToToday)
  const stepCalendar = useJotStore((s) => s.stepCalendar)
  const selectTask = useJotStore((s) => s.selectTask)
  const toggleTaskStatus = useJotStore((s) => s.toggleTaskStatus)
  const updateTask = useJotStore((s) => s.updateTask)
  const createTask = useJotStore((s) => s.createTask)
  const moveDraggingTask = useJotStore((s) => s.moveDraggingTask)
  const clearDraggingTask = useJotStore((s) => s.clearDraggingTask)

  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const columnsGridRef = useRef<HTMLDivElement>(null)

  const [previewSlot, setPreviewSlot] = useState<PreviewSlot | null>(null)
  const [quickCreate, setQuickCreate] = useState<QuickCreateSlot | null>(null)
  const [quickTitle, setQuickTitle] = useState('')
  const quickInputRef = useRef<HTMLInputElement>(null)
  const suppressNextClickRef = useRef(false)

  const todayKey = getTodayKey()
  const [nowMinutes, setNowMinutes] = useState<number>(() => {
    const now = new Date()
    return now.getHours() * 60 + now.getMinutes()
  })
  useEffect(() => {
    const update = (): void => {
      const now = new Date()
      setNowMinutes(now.getHours() * 60 + now.getMinutes())
    }
    const interval = setInterval(update, 15_000)
    return () => clearInterval(interval)
  }, [])
  const visibleDays = useMemo(
    () => getCalendarDays(anchorDate, calendarView),
    [anchorDate, calendarView]
  )
  const todayIndex = visibleDays.findIndex((d) => formatDateKey(d) === todayKey)
  const visibleDayKeys = useMemo(() => visibleDays.map(formatDateKey), [visibleDays])

  // Auto-scroll to 07:30 on mount
  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 7.5 * HOUR_HEIGHT
    }
  }, [])

  // Focus inline quick-create input when opened
  useEffect(() => {
    if (quickCreate) {
      setTimeout(() => quickInputRef.current?.focus(), 0)
    }
  }, [quickCreate])

  // Compute grid slot from viewport pointer coordinates
  const hitTestGrid = useCallback(
    (
      clientX: number,
      clientY: number,
      grabOffsetY = 0
    ): { dateKey: string; startMinutes: number } | null => {
      const gridEl = columnsGridRef.current
      if (!gridEl) return null
      const rect = gridEl.getBoundingClientRect()
      if (
        clientX < rect.left ||
        clientX > rect.right ||
        clientY < rect.top ||
        clientY > rect.bottom
      ) {
        return null
      }
      const colWidth = rect.width / visibleDayKeys.length
      const colIndex = Math.max(
        0,
        Math.min(visibleDayKeys.length - 1, Math.floor((clientX - rect.left) / colWidth))
      )
      const relY = clientY - rect.top - grabOffsetY
      const rawMinutes = (relY / HOUR_HEIGHT) * 60
      const startMinutes = Math.max(0, Math.min(24 * 60 - 15, snapMinutesTo15(rawMinutes)))
      return {
        dateKey: visibleDayKeys[colIndex],
        startMinutes
      }
    },
    [visibleDayKeys]
  )

  // Global pointer tracking for Sidebar -> Calendar drag
  useEffect(() => {
    if (!draggingTask) return

    const onPointerMove = (e: PointerEvent): void => {
      moveDraggingTask(e.clientX, e.clientY)
      const hit = hitTestGrid(e.clientX, e.clientY, 12)
      if (hit) {
        setPreviewSlot({
          mode: 'drop',
          taskId: draggingTask.task.id,
          title: draggingTask.task.title,
          category: draggingTask.task.category ?? 'mint',
          dateKey: hit.dateKey,
          startMinutes: hit.startMinutes,
          durationMin: draggingTask.task.duration_min ?? 30
        })
      } else {
        setPreviewSlot(null)
      }
    }

    const onPointerUp = (e: PointerEvent): void => {
      document.body.classList.remove('jot-dragging')
      const hit = hitTestGrid(e.clientX, e.clientY, 12)
      if (hit) {
        const range = createScheduledRange(
          hit.dateKey,
          hit.startMinutes,
          draggingTask.task.duration_min ?? 30
        )
        void updateTask({
          id: draggingTask.task.id,
          due_date: hit.dateKey,
          end_date: null,
          ...range
        })
      }
      setPreviewSlot(null)
      clearDraggingTask()
    }

    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerUp)
    return () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerUp)
    }
  }, [draggingTask, hitTestGrid, moveDraggingTask, clearDraggingTask, updateTask])

  // Pointer handler: Move an existing calendar block across times/days
  const handleStartBlockMove = (
    task: Task,
    durationMin: number,
    e: React.PointerEvent<HTMLDivElement>
  ): void => {
    if (e.button !== 0 || task.is_external_gcal) return
    const target = e.target as HTMLElement
    if (target.closest('button')) return

    const startX = e.clientX
    const startY = e.clientY
    const blockRect = e.currentTarget.getBoundingClientRect()
    const grabOffsetY = startY - blockRect.top
    let isDragging = false
    let latestSlot: PreviewSlot | null = null

    const onMove = (moveEvent: PointerEvent): void => {
      if (!isDragging && Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY) > 5) {
        isDragging = true
        suppressNextClickRef.current = true
        document.body.classList.add('jot-dragging')
      }
      if (!isDragging) return

      const hit = hitTestGrid(moveEvent.clientX, moveEvent.clientY, grabOffsetY)
      if (hit) {
        latestSlot = {
          mode: 'move',
          taskId: task.id,
          title: task.title,
          category: task.category ?? 'mint',
          dateKey: hit.dateKey,
          startMinutes: hit.startMinutes,
          durationMin
        }
        setPreviewSlot(latestSlot)
      }
    }

    const onUp = (): void => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      document.body.classList.remove('jot-dragging')

      if (isDragging && latestSlot) {
        const range = createScheduledRange(
          latestSlot.dateKey,
          latestSlot.startMinutes,
          latestSlot.durationMin
        )
        void updateTask({
          id: task.id,
          due_date: latestSlot.dateKey,
          ...range
        })
      }
      setPreviewSlot(null)
      if (isDragging) {
        setTimeout(() => {
          suppressNextClickRef.current = false
        }, 40)
      }
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  // Pointer handler: Resize bottom edge of a calendar block in 15-min increments
  const handleStartBlockResize = (
    task: Task,
    dateKey: string,
    startMinutes: number,
    initialDurationMin: number,
    e: React.PointerEvent<HTMLDivElement>
  ): void => {
    if (e.button !== 0 || task.is_external_gcal) return
    e.preventDefault()
    suppressNextClickRef.current = true
    document.body.classList.add('jot-resizing')

    const startY = e.clientY
    let latestDuration = initialDurationMin

    setPreviewSlot({
      mode: 'resize',
      taskId: task.id,
      title: task.title,
      category: task.category ?? 'mint',
      dateKey,
      startMinutes,
      durationMin: initialDurationMin
    })

    const onMove = (moveEvent: PointerEvent): void => {
      const deltaY = moveEvent.clientY - startY
      const deltaMinutes = snapMinutesTo15((deltaY / HOUR_HEIGHT) * 60)
      const maxDuration = 24 * 60 - startMinutes
      latestDuration = Math.max(15, Math.min(maxDuration, initialDurationMin + deltaMinutes))
      setPreviewSlot({
        mode: 'resize',
        taskId: task.id,
        title: task.title,
        category: task.category ?? 'mint',
        dateKey,
        startMinutes,
        durationMin: latestDuration
      })
    }

    const onUp = (): void => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      document.body.classList.remove('jot-resizing')

      if (latestDuration !== initialDurationMin) {
        const range = createScheduledRange(dateKey, startMinutes, latestDuration)
        void updateTask({
          id: task.id,
          ...range
        })
      }
      setPreviewSlot(null)
      setTimeout(() => {
        suppressNextClickRef.current = false
      }, 40)
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  // Group scheduled tasks by visible day key
  const blocksByDay = useMemo(() => {
    const map = new Map<string, PositionedBlock[]>()
    for (const key of visibleDayKeys) {
      const dayTasks = tasks.filter(
        (t) => t.scheduled_start && formatDateKey(new Date(t.scheduled_start)) === key
      )
      map.set(key, computeOverlapLayout(dayTasks))
    }
    return map
  }, [tasks, visibleDayKeys])

  // Pack multi-day tasks overlapping visibleDays into horizontal all-day lanes
  const multiDaySpanningBars = useMemo(() => {
    if (visibleDayKeys.length === 0) return { bars: [], laneCount: 0 }
    const firstKey = visibleDayKeys[0]
    const lastKey = visibleDayKeys[visibleDayKeys.length - 1]
    const totalCols = visibleDayKeys.length

    const overlapping = tasks
      .filter(
        (t) =>
          !t.is_external_gcal &&
          isMultiDayTask(t) &&
          (t.due_date as string) <= lastKey &&
          (t.end_date as string) >= firstKey
      )
      .sort((a, b) => {
        const cmp = (a.due_date as string).localeCompare(b.due_date as string)
        if (cmp !== 0) return cmp
        return (b.end_date as string).localeCompare(a.end_date as string)
      })

    const laneEndCols: number[] = []
    const bars: Array<{
      task: Task
      startCol: number
      endCol: number
      lane: number
      continuesLeft: boolean
      continuesRight: boolean
    }> = []

    for (const task of overlapping) {
      const startDate = task.due_date as string
      const endDate = task.end_date as string
      const startCol = Math.max(0, diffDaysBetweenKeys(firstKey, startDate))
      const endCol = Math.min(totalCols - 1, diffDaysBetweenKeys(firstKey, endDate))

      let lane = laneEndCols.findIndex((lastEnd) => lastEnd < startCol)
      if (lane === -1) {
        lane = laneEndCols.length
        laneEndCols.push(endCol)
      } else {
        laneEndCols[lane] = endCol
      }

      bars.push({
        task,
        startCol,
        endCol,
        lane,
        continuesLeft: startDate < firstKey,
        continuesRight: endDate > lastKey
      })
    }

    return { bars, laneCount: laneEndCols.length }
  }, [tasks, visibleDayKeys])

  const handleColumnDoubleClick = (dateKey: string, e: React.MouseEvent<HTMLDivElement>): void => {
    const rect = e.currentTarget.getBoundingClientRect()
    const relY = e.clientY - rect.top
    const startMinutes = Math.max(
      0,
      Math.min(24 * 60 - 30, snapMinutesTo15((relY / HOUR_HEIGHT) * 60))
    )
    setQuickCreate({ dateKey, startMinutes })
    setQuickTitle('')
  }

  const submitQuickBlock = (e: React.FormEvent): void => {
    e.preventDefault()
    if (!quickCreate || !quickTitle.trim()) {
      setQuickCreate(null)
      return
    }
    const parsed = parseQuickTaskInput(quickTitle)
    const range = createScheduledRange(
      quickCreate.dateKey,
      quickCreate.startMinutes,
      parsed.duration_min ?? 30
    )
    void createTask({
      title: parsed.title,
      category: parsed.category,
      tag: parsed.tag,
      due_date: quickCreate.dateKey,
      ...range
    })
    setQuickCreate(null)
    setQuickTitle('')
  }

  return (
    <main
      className="flex-1 flex flex-col h-full min-w-0 overflow-hidden"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    >
      {/* Calendar Header Toolbar */}
      <header
        className="flex items-center justify-between px-5 h-[58px] shrink-0 select-none"
        style={{ borderBottom: '1px solid var(--border-subtle)' }}
      >
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={toggleSidebar}
            title={sidebarOpen ? 'Hide task sidebar' : 'Show task sidebar'}
            className="w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer hover:bg-[var(--bg-hover)]"
            style={{ color: 'var(--text-secondary)' }}
          >
            {sidebarOpen ? <PanelLeftClose size={17} /> : <PanelLeftOpen size={17} />}
          </button>

          <h2
            className="font-display font-bold text-[22px] tracking-[-0.03em] truncate"
            style={{ color: 'var(--text-primary)' }}
          >
            {formatMonthYear(visibleDays)}
          </h2>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {/* Date Navigation */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => stepCalendar(-1)}
              title="Previous"
              className="w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer hover:bg-[var(--bg-hover)]"
              style={{ color: 'var(--text-secondary)' }}
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              onClick={jumpToToday}
              className="px-2.5 h-7 rounded-lg text-xs font-semibold transition-colors cursor-pointer hover:bg-[var(--bg-hover)]"
              style={{
                color: 'var(--text-primary)',
                border: '1px solid var(--border-strong)'
              }}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => stepCalendar(1)}
              title="Next"
              className="w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer hover:bg-[var(--bg-hover)]"
              style={{ color: 'var(--text-secondary)' }}
            >
              <ChevronRight size={16} />
            </button>
          </div>

          {/* Day / 3-Day / Week Segmented Switch */}
          <div
            className="flex items-center p-0.5 rounded-lg"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              border: '1px solid var(--border-subtle)'
            }}
          >
            {(['day', '3day', 'week'] as CalendarViewMode[]).map((mode) => {
              const active = calendarView === mode
              const label = mode === 'day' ? 'Day' : mode === '3day' ? '3-Day' : 'Week'
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => void setCalendarView(mode)}
                  className="px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--bg-canvas)' : 'transparent',
                    color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                    boxShadow: active ? '0 1px 2px rgba(0,0,0,0.16)' : 'none'
                  }}
                >
                  {label}
                </button>
              )
            })}
          </div>
        </div>
      </header>

      {/* Sticky Day Column Headers */}
      <div
        className="flex shrink-0 select-none pr-[6px]"
        style={{
          borderBottom: '1px solid var(--border-subtle)',
          backgroundColor: 'var(--bg-canvas)'
        }}
      >
        {/* Time Gutter Spacer */}
        <div className="w-[66px] shrink-0" />

        <div
          className="flex-1 grid"
          style={{ gridTemplateColumns: `repeat(${visibleDays.length}, minmax(0, 1fr))` }}
        >
          {visibleDays.map((day) => {
            const key = formatDateKey(day)
            const isToday = key === todayKey
            const isAnchor = key === anchorDate
            return (
              <button
                key={key}
                type="button"
                onClick={() => setAnchorDate(key)}
                className="flex flex-col items-center justify-center gap-1 py-2.5 transition-colors cursor-pointer hover:bg-[var(--bg-hover)]"
              >
                <span
                  className="text-[11px] font-semibold uppercase tracking-[0.06em] leading-none"
                  style={{ color: isToday ? 'var(--accent-coral)' : 'var(--text-secondary)' }}
                >
                  {formatWeekdayShort(day)}
                </span>

                {/* Stacked large date number with hand-drawn SVG circle for Today */}
                <span
                  className="relative inline-flex items-center justify-center w-11 h-10 rounded-full"
                  style={{
                    backgroundColor: !isToday && isAnchor ? 'var(--bg-elevated)' : 'transparent'
                  }}
                >
                  <span
                    className="font-display font-semibold text-[19px] leading-none tabular-nums relative z-10"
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
                        strokeWidth="1.9"
                        strokeLinecap="round"
                        opacity="0.92"
                      />
                    </svg>
                  )}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Auto-Hiding Multi-Day / All-Day Spanning Strip */}
      {multiDaySpanningBars.laneCount > 0 && (
        <div
          className="flex shrink-0 select-none pr-[6px]"
          style={{
            borderBottom: '1px solid var(--border-subtle)',
            backgroundColor: 'var(--bg-canvas)'
          }}
        >
          <div
            className="w-[66px] shrink-0 flex items-center justify-end pr-2.5 text-[10px] font-medium uppercase tracking-wider"
            style={{ color: 'var(--text-muted)' }}
          >
            All-day
          </div>

          <div
            className="flex-1 relative"
            style={{ height: `${multiDaySpanningBars.laneCount * 28 + 8}px` }}
          >
            {/* Matching subtle vertical column dividers */}
            <div
              className="absolute inset-0 grid pointer-events-none"
              style={{ gridTemplateColumns: `repeat(${visibleDays.length}, minmax(0, 1fr))` }}
            >
              {visibleDays.map((day) => (
                <div
                  key={formatDateKey(day)}
                  style={{ borderLeft: '1px solid var(--grid-line)' }}
                />
              ))}
            </div>

            {multiDaySpanningBars.bars.map((bar) => {
              const totalCols = visibleDays.length
              const leftPct = (bar.startCol / totalCols) * 100
              const widthPct = ((bar.endCol - bar.startCol + 1) / totalCols) * 100
              const isDone = bar.task.status === 'done'
              const isSelected = selectedTaskId === bar.task.id
              const bgVar = bar.task.category
                ? `var(--block-${bar.task.category}-bg)`
                : 'var(--accent-coral-soft)'

              return (
                <div
                  key={bar.task.id}
                  onClick={() => selectTask(bar.task.id)}
                  className={`absolute flex items-center gap-1.5 px-2 cursor-pointer transition-opacity ${
                    bar.continuesLeft && bar.continuesRight
                      ? 'rounded-none'
                      : bar.continuesLeft
                        ? 'rounded-r-md'
                        : bar.continuesRight
                          ? 'rounded-l-md'
                          : 'rounded-md'
                  }`}
                  style={{
                    top: `${bar.lane * 28 + 4}px`,
                    height: '24px',
                    left: `calc(${leftPct}% + ${bar.continuesLeft ? 0 : 4}px)`,
                    width: `calc(${widthPct}% - ${(bar.continuesLeft ? 0 : 4) + (bar.continuesRight ? 0 : 4)}px)`,
                    backgroundColor: bgVar,
                    outline: isSelected ? '1.5px solid var(--accent-coral)' : 'none',
                    opacity: isDone ? 0.68 : 1
                  }}
                >
                  <TaskCheckbox
                    checked={isDone}
                    onToggle={() => void toggleTaskStatus(bar.task.id)}
                    size="sm"
                  />
                  <div className="text-[12px] font-medium truncate flex-1 min-w-0 leading-none">
                    <HandDrawnStrike text={bar.task.title} checked={isDone} truncate />
                  </div>
                  {bar.task.due_date && bar.task.end_date && (
                    <span
                      className="text-[10px] font-medium tabular-nums shrink-0 opacity-80"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {formatDateSpan(bar.task.due_date, bar.task.end_date)}
                    </span>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Scrollable 24-Hour Time Grid */}
      <div ref={scrollContainerRef} className="flex-1 overflow-y-auto overflow-x-hidden relative">
        <div className="flex relative" style={{ height: `${TOTAL_GRID_HEIGHT}px` }}>
          {/* Left Hour Labels Gutter */}
          <div className="w-[66px] shrink-0 relative select-none">
            {HOURS.map((hour) => {
              const hiddenNearNow = todayIndex !== -1 && Math.abs(hour * 60 - nowMinutes) <= 18
              return (
                <div
                  key={hour}
                  className="absolute right-2.5 text-[11px] font-medium tabular-nums leading-none transition-opacity"
                  style={{
                    top: `${hour * HOUR_HEIGHT}px`,
                    transform: hour === 0 ? 'translateY(4px)' : 'translateY(-50%)',
                    color: 'var(--text-muted)',
                    opacity: hiddenNearNow ? 0 : 1
                  }}
                >
                  {formatHourLabel(hour)}
                </div>
              )
            })}
            {todayIndex !== -1 && (
              <CurrentTimeGutterPill nowMinutes={nowMinutes} hourHeight={HOUR_HEIGHT} />
            )}
          </div>

          {/* Day Columns Canvas */}
          <div
            ref={columnsGridRef}
            className="flex-1 grid relative"
            style={{
              gridTemplateColumns: `repeat(${visibleDays.length}, minmax(0, 1fr))`
            }}
          >
            {/* Subtle connector thread from gutter pill to Today column in Week view */}
            {todayIndex > 0 && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-0 z-20"
                style={{
                  top: `${(nowMinutes / 60) * HOUR_HEIGHT}px`,
                  width: `${(todayIndex / visibleDays.length) * 100}%`,
                  height: '1px',
                  transform: 'translateY(-50%)',
                  backgroundColor: 'var(--accent-coral)',
                  opacity: 0.25
                }}
              />
            )}
            {visibleDays.map((day) => {
              const dateKey = formatDateKey(day)
              const isToday = dateKey === todayKey
              const blocks = blocksByDay.get(dateKey) ?? []

              return (
                <div
                  key={dateKey}
                  onDoubleClick={(e) => handleColumnDoubleClick(dateKey, e)}
                  className="relative h-full"
                  style={{
                    borderLeft: '1px solid var(--grid-line)',
                    backgroundColor: isToday ? 'var(--accent-coral-tint)' : 'transparent'
                  }}
                >
                  {/* Hour & Half-Hour Gridlines */}
                  {HOURS.map((hour) => (
                    <div
                      key={hour}
                      className="absolute left-0 right-0 pointer-events-none"
                      style={{
                        top: `${hour * HOUR_HEIGHT}px`,
                        height: `${HOUR_HEIGHT}px`,
                        borderTop: hour === 0 ? 'none' : '1px solid var(--grid-line)'
                      }}
                    >
                      <div
                        className="absolute left-0 right-0"
                        style={{
                          top: `${HOUR_HEIGHT / 2}px`,
                          borderTop: '1px dashed var(--grid-line-half)'
                        }}
                      />
                    </div>
                  ))}

                  {/* Scheduled Time Blocks */}
                  {blocks.map((block) => {
                    const isResizing =
                      previewSlot?.mode === 'resize' && previewSlot.taskId === block.task.id
                    const effectiveDuration = isResizing
                      ? previewSlot.durationMin
                      : block.durationMin

                    return (
                      <TimeBlock
                        key={block.task.id}
                        task={block.task}
                        startMinutes={block.startMinutes}
                        durationMin={effectiveDuration}
                        columnIndex={block.columnIndex}
                        totalColumns={block.totalColumns}
                        isSelected={selectedTaskId === block.task.id}
                        isBeingManipulated={
                          previewSlot?.mode !== 'resize' && previewSlot?.taskId === block.task.id
                        }
                        isResizing={isResizing}
                        onSelect={() => {
                          if (suppressNextClickRef.current) return
                          selectTask(block.task.id)
                        }}
                        onToggleDone={() => void toggleTaskStatus(block.task.id)}
                        onStartMove={(e) => handleStartBlockMove(block.task, block.durationMin, e)}
                        onStartResize={(e) =>
                          handleStartBlockResize(
                            block.task,
                            dateKey,
                            block.startMinutes,
                            block.durationMin,
                            e
                          )
                        }
                      />
                    )
                  })}

                  {/* Live Snapped Preview Block (Drag Drop / Move) */}
                  {previewSlot &&
                    previewSlot.mode !== 'resize' &&
                    previewSlot.dateKey === dateKey && (
                      <div
                        className="pointer-events-none absolute left-[3px] right-[3px] rounded-lg px-2 py-1 z-40 flex flex-col justify-between"
                        style={{
                          top: `${(previewSlot.startMinutes / 60) * HOUR_HEIGHT + 1}px`,
                          height: `${Math.max(22, (previewSlot.durationMin / 60) * HOUR_HEIGHT - 2)}px`,
                          backgroundColor: `var(--block-${previewSlot.category}-bg)`,
                          outline: `1.5px dashed var(--block-${previewSlot.category}-dot)`
                        }}
                      >
                        <div className="flex items-center justify-between gap-2 min-w-0">
                          <span
                            className="text-[12px] font-semibold truncate"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            {previewSlot.title}
                          </span>
                          <span
                            className="text-[11px] font-semibold tabular-nums shrink-0"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            {formatMinutesLabel(previewSlot.startMinutes)} –{' '}
                            {formatMinutesLabel(previewSlot.startMinutes + previewSlot.durationMin)}{' '}
                            ({formatDuration(previewSlot.durationMin)})
                          </span>
                        </div>
                      </div>
                    )}

                  {/* Double-Click Inline Quick Block Creator */}
                  {quickCreate && quickCreate.dateKey === dateKey && (
                    <form
                      onSubmit={submitQuickBlock}
                      onClick={(e) => e.stopPropagation()}
                      onDoubleClick={(e) => e.stopPropagation()}
                      className="absolute left-[4px] right-[4px] z-40 rounded-lg p-2"
                      style={{
                        top: `${(quickCreate.startMinutes / 60) * HOUR_HEIGHT}px`,
                        backgroundColor: 'var(--bg-elevated)',
                        border: '1.5px solid var(--accent-coral)',
                        boxShadow: 'var(--shadow-ghost)'
                      }}
                    >
                      <input
                        ref={quickInputRef}
                        type="text"
                        value={quickTitle}
                        onChange={(e) => setQuickTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            setQuickCreate(null)
                          }
                        }}
                        onBlur={() => {
                          if (!quickTitle.trim()) setQuickCreate(null)
                        }}
                        placeholder={`New block at ${formatMinutesLabel(quickCreate.startMinutes)} (e.g. 45m #deep)`}
                        className="w-full bg-transparent text-[13px] font-medium outline-none placeholder:text-[var(--text-muted)]"
                        style={{ color: 'var(--text-primary)' }}
                      />
                    </form>
                  )}

                  {/* Live Current-Time Line (Today column only) */}
                  {isToday && <CurrentTimeLine nowMinutes={nowMinutes} hourHeight={HOUR_HEIGHT} />}
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </main>
  )
}
