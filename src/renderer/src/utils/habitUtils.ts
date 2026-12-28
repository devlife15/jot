import type { Habit, HabitLog } from '@shared/types'
import { addDaysToKey, diffDaysBetweenKeys, formatDateKey } from './dateUtils'

export interface YearHeatmapCell {
  dateKey: string
  inYear: boolean
}

export interface YearHeatmapData {
  weeks: YearHeatmapCell[][]
  monthLabels: Array<{ colIndex: number; label: string }>
}

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec'
]

export function buildYearHeatmapWeeks(year: number): YearHeatmapData {
  const jan1 = new Date(year, 0, 1)
  const dec31 = new Date(year, 11, 31)

  // Start on Monday on or before Jan 1
  const jan1Dow = jan1.getDay() // 0=Sun..6=Sat
  const offsetBack = jan1Dow === 0 ? 6 : jan1Dow - 1
  const gridStart = new Date(year, 0, 1 - offsetBack)

  // End on Sunday on or after Dec 31
  const dec31Dow = dec31.getDay()
  const offsetForward = dec31Dow === 0 ? 0 : 7 - dec31Dow
  const gridEnd = new Date(year, 11, 31 + offsetForward)

  const weeks: YearHeatmapCell[][] = []
  const monthLabels: Array<{ colIndex: number; label: string }> = []
  const seenMonths = new Set<number>()

  const cursor = new Date(gridStart)
  let colIndex = 0

  while (cursor <= gridEnd) {
    const col: YearHeatmapCell[] = []
    for (let row = 0; row < 7; row += 1) {
      const inYear = cursor.getFullYear() === year
      const dateKey = formatDateKey(cursor)
      col.push({ dateKey, inYear })

      if (inYear && !seenMonths.has(cursor.getMonth()) && cursor.getDate() <= 7) {
        seenMonths.add(cursor.getMonth())
        monthLabels.push({ colIndex, label: SHORT_MONTHS[cursor.getMonth()] })
      }

      cursor.setDate(cursor.getDate() + 1)
    }
    weeks.push(col)
    colIndex += 1
  }

  return { weeks, monthLabels }
}

export interface MonthDayCell {
  dateKey: string | null
  dayNumber: number | null
}

export function buildMonthGridMondayFirst(year: number, monthIndex: number): MonthDayCell[] {
  const firstDay = new Date(year, monthIndex, 1)
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate()
  const firstDow = firstDay.getDay() // 0=Sun..6=Sat
  const leadingEmpty = firstDow === 0 ? 6 : firstDow - 1

  const cells: MonthDayCell[] = []
  for (let i = 0; i < leadingEmpty; i += 1) {
    cells.push({ dateKey: null, dayNumber: null })
  }
  for (let d = 1; d <= daysInMonth; d += 1) {
    const dateKey = `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    cells.push({ dateKey, dayNumber: d })
  }
  const remainder = cells.length % 7
  if (remainder !== 0) {
    for (let i = 0; i < 7 - remainder; i += 1) {
      cells.push({ dateKey: null, dayNumber: null })
    }
  }
  return cells
}

export interface HabitStats {
  currentStreak: number
  longestStreak: number
  totalDaysAllTime: number
  yearDaysLogged: number
  yearTotalValue: number
  yearAverageValue: number
  completionRatePct: number
  maxValue: number
}

export function computeHabitStats(
  habit: Habit,
  logs: HabitLog[],
  year: number,
  todayKey: string
): HabitStats {
  const positiveLogs = logs
    .filter((l) => l.value > 0)
    .sort((a, b) => a.log_date.localeCompare(b.log_date))

  const loggedDateSet = new Set(positiveLogs.map((l) => l.log_date))
  const totalDaysAllTime = loggedDateSet.size

  // Current streak (counts back from today, or yesterday if today not logged yet)
  let currentStreak = 0
  let checkKey = loggedDateSet.has(todayKey) ? todayKey : addDaysToKey(todayKey, -1)
  while (loggedDateSet.has(checkKey)) {
    currentStreak += 1
    checkKey = addDaysToKey(checkKey, -1)
  }

  // Longest streak all-time
  let longestStreak = 0
  let run = 0
  let prevDate: string | null = null
  for (const log of positiveLogs) {
    if (prevDate && diffDaysBetweenKeys(prevDate, log.log_date) === 1) {
      run += 1
    } else {
      run = 1
    }
    if (run > longestStreak) longestStreak = run
    prevDate = log.log_date
  }

  // Year metrics
  const yearPrefix = `${year}-`
  const yearLogs = positiveLogs.filter((l) => l.log_date.startsWith(yearPrefix))
  const yearDaysLogged = yearLogs.length
  const yearTotalValue = yearLogs.reduce((sum, l) => sum + l.value, 0)
  const yearAverageValue = yearDaysLogged > 0 ? yearTotalValue / yearDaysLogged : 0
  const maxValue = positiveLogs.reduce((m, l) => Math.max(m, l.value), 0)

  // Completion rate for the selected year (from first tracked/created date in year up to today/Dec 31)
  const jan1Key = `${year}-01-01`
  const dec31Key = `${year}-12-31`
  const createdDateKey = habit.created_at.slice(0, 10)
  const firstYearLog = yearLogs[0]?.log_date ?? null
  let windowStart = createdDateKey > jan1Key ? createdDateKey : jan1Key
  if (firstYearLog && firstYearLog < windowStart) {
    windowStart = firstYearLog
  }
  const windowEnd = todayKey < dec31Key ? todayKey : dec31Key

  let completionRatePct = 0
  if (windowEnd >= windowStart) {
    const elapsedDays = diffDaysBetweenKeys(windowStart, windowEnd) + 1
    completionRatePct = Math.min(100, Math.round((yearDaysLogged / Math.max(1, elapsedDays)) * 100))
  }

  return {
    currentStreak,
    longestStreak,
    totalDaysAllTime,
    yearDaysLogged,
    yearTotalValue,
    yearAverageValue,
    completionRatePct,
    maxValue
  }
}

export function getHeatIntensityOpacity(
  habit: Habit,
  value: number | undefined,
  maxValue: number
): number {
  if (!value || value <= 0) return 0
  if (habit.kind === 'boolean') return 0.94

  const denom =
    habit.target_value && habit.target_value > 0 ? habit.target_value : Math.max(1, maxValue)
  const ratio = value / denom
  if (ratio >= 1) return 1
  if (ratio >= 0.66) return 0.78
  if (ratio >= 0.33) return 0.56
  return 0.34
}

export function formatCountValue(value: number): string {
  if (Number.isInteger(value)) return value.toLocaleString('en-US')
  return value.toFixed(1)
}
