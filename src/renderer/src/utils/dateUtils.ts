import type { CalendarViewMode, Task } from '@shared/types'
import { dateKeyToUtcDayNumber } from '@shared/recurrence'

export function formatDateKey(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function getTodayKey(): string {
  return formatDateKey(new Date())
}

export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0)
}

export function addDays(date: Date, delta: number): Date {
  const next = new Date(date)
  next.setDate(next.getDate() + delta)
  return next
}

export function addDaysToKey(dateKey: string, delta: number): string {
  return formatDateKey(addDays(parseDateKey(dateKey), delta))
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

export function isTodayKey(dateKey: string): boolean {
  return dateKey === getTodayKey()
}

export function getCalendarDays(anchorDateKey: string, view: CalendarViewMode): Date[] {
  const anchor = parseDateKey(anchorDateKey)
  if (view === 'day') {
    return [anchor]
  }
  if (view === '3day') {
    return [anchor, addDays(anchor, 1), addDays(anchor, 2)]
  }
  // Week view: start on Monday of the anchor week
  const dayOfWeek = anchor.getDay() // 0 = Sun, 1 = Mon...
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek
  const monday = addDays(anchor, diffToMonday)
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i))
}

export function formatMonthYear(dates: Date[]): string {
  if (dates.length === 0) return ''
  const first = dates[0]
  const last = dates[dates.length - 1]
  const firstMonth = first.toLocaleDateString('en-US', { month: 'long' })
  const lastMonth = last.toLocaleDateString('en-US', { month: 'long' })
  if (first.getFullYear() !== last.getFullYear()) {
    return `${first.toLocaleDateString('en-US', { month: 'short' })} ${first.getFullYear()} – ${last.toLocaleDateString('en-US', { month: 'short' })} ${last.getFullYear()}`
  }
  if (firstMonth !== lastMonth) {
    return `${first.toLocaleDateString('en-US', { month: 'short' })} – ${last.toLocaleDateString('en-US', { month: 'short' })} ${last.getFullYear()}`
  }
  return `${firstMonth} ${first.getFullYear()}`
}

export function formatWeekdayShort(date: Date): string {
  return date.toLocaleDateString('en-US', { weekday: 'short' })
}

export function formatHumanDate(dateKey: string): string {
  const today = getTodayKey()
  if (dateKey === today) return 'Today'
  if (dateKey === addDaysToKey(today, 1)) return 'Tomorrow'
  if (dateKey === addDaysToKey(today, -1)) return 'Yesterday'
  const d = parseDateKey(dateKey)
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
}

export function formatTimeShort(isoString: string): string {
  const d = new Date(isoString)
  return d.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  })
}

export function formatTimeInputValue(isoString: string): string {
  const d = new Date(isoString)
  const h = String(d.getHours()).padStart(2, '0')
  const m = String(d.getMinutes()).padStart(2, '0')
  return `${h}:${m}`
}

export function formatTimeRange(startIso: string, endIso: string): string {
  const startStr = formatTimeShort(startIso)
  const endStr = formatTimeShort(endIso)
  const startParts = startStr.split(' ')
  const endParts = endStr.split(' ')
  if (startParts.length === 2 && endParts.length === 2 && startParts[1] === endParts[1]) {
    return `${startParts[0]} – ${endStr}`
  }
  return `${startStr} – ${endStr}`
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes}m`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m === 0 ? `${h}h` : `${h}h ${m}m`
}

export function minutesFromMidnight(isoString: string): number {
  const d = new Date(isoString)
  return d.getHours() * 60 + d.getMinutes()
}

export function createScheduledRange(
  dateKey: string,
  startMinutes: number,
  durationMin: number
): { scheduled_start: string; scheduled_end: string; duration_min: number } {
  const clampedStart = Math.max(0, Math.min(24 * 60 - 15, startMinutes))
  const safeDuration = Math.max(15, Math.min(24 * 60 - clampedStart, durationMin))
  const base = parseDateKey(dateKey)
  const start = new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate(),
    Math.floor(clampedStart / 60),
    clampedStart % 60,
    0,
    0
  )
  const end = new Date(start.getTime() + safeDuration * 60_000)
  return {
    scheduled_start: start.toISOString(),
    scheduled_end: end.toISOString(),
    duration_min: safeDuration
  }
}

export function snapMinutesTo15(minutes: number): number {
  return Math.round(minutes / 15) * 15
}

export function formatHourLabel(hour: number): string {
  const normalized = ((hour % 24) + 24) % 24
  const period = normalized >= 12 ? 'PM' : 'AM'
  const hour12 = normalized % 12 === 0 ? 12 : normalized % 12
  return `${hour12} ${period}`
}

export function formatMinutesLabel(minutes: number): string {
  const normalized = ((minutes % (24 * 60)) + 24 * 60) % (24 * 60)
  const hour24 = Math.floor(normalized / 60)
  const mins = normalized % 60
  const period = hour24 >= 12 ? 'PM' : 'AM'
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12
  return `${hour12}:${String(mins).padStart(2, '0')} ${period}`
}

export function diffDaysBetweenKeys(startKey: string, endKey: string): number {
  return dateKeyToUtcDayNumber(endKey) - dateKeyToUtcDayNumber(startKey)
}

export function isMultiDayTask(task: Pick<Task, 'due_date' | 'end_date'>): boolean {
  return Boolean(task.due_date && task.end_date && task.end_date > task.due_date)
}

export function doesTaskCoverDate(task: Task, dateKey: string): boolean {
  if (isMultiDayTask(task)) {
    return dateKey >= (task.due_date as string) && dateKey <= (task.end_date as string)
  }
  if (task.scheduled_start) {
    return formatDateKey(new Date(task.scheduled_start)) === dateKey
  }
  return task.due_date === dateKey
}

export function getTaskSpanInfo(
  task: Pick<Task, 'due_date' | 'end_date'>,
  dateKey: string
): { dayIndex: number; totalDays: number } | null {
  if (!isMultiDayTask(task)) return null
  const start = task.due_date as string
  const end = task.end_date as string
  if (dateKey < start || dateKey > end) return null
  const totalDays = diffDaysBetweenKeys(start, end) + 1
  const dayIndex = diffDaysBetweenKeys(start, dateKey) + 1
  return { dayIndex, totalDays }
}

export function formatDateSpan(startKey: string, endKey: string): string {
  const start = parseDateKey(startKey)
  const end = parseDateKey(endKey)
  const startMonth = start.toLocaleDateString('en-US', { month: 'short' })
  const endMonth = end.toLocaleDateString('en-US', { month: 'short' })
  if (start.getFullYear() === end.getFullYear() && start.getMonth() === end.getMonth()) {
    return `${startMonth} ${start.getDate()} – ${end.getDate()}`
  }
  return `${startMonth} ${start.getDate()} – ${endMonth} ${end.getDate()}`
}

export function isTaskOverdue(task: Task, todayKey: string): boolean {
  if (task.status !== 'todo' || task.is_external_gcal || task.routine_id) return false
  if (isMultiDayTask(task)) {
    return (task.end_date as string) < todayKey
  }
  const effective = task.scheduled_start
    ? formatDateKey(new Date(task.scheduled_start))
    : task.due_date
  return effective !== null && effective < todayKey
}
