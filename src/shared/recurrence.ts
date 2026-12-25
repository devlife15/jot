import type { RecurrenceType } from './types'

export interface RecurrenceRuleLike {
  recurrence_type: RecurrenceType
  interval: number
  weekdays: number[]
  month_day: number | null
  start_date: string
}

export const WEEKDAYS_MONDAY_FIRST: Array<{ value: number; short: string; letter: string }> = [
  { value: 1, short: 'Mon', letter: 'M' },
  { value: 2, short: 'Tue', letter: 'T' },
  { value: 3, short: 'Wed', letter: 'W' },
  { value: 4, short: 'Thu', letter: 'T' },
  { value: 5, short: 'Fri', letter: 'F' },
  { value: 6, short: 'Sat', letter: 'S' },
  { value: 0, short: 'Sun', letter: 'S' }
]

const WEEKDAY_SHORT_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export function parseDateKeyParts(dateKey: string): { year: number; month: number; day: number } {
  const [y, m, d] = dateKey.split('-').map(Number)
  return { year: y, month: m, day: d }
}

export function dateKeyToUtcDayNumber(dateKey: string): number {
  const { year, month, day } = parseDateKeyParts(dateKey)
  return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000)
}

export function utcDayNumberToDateKey(dayNum: number): string {
  const d = new Date(dayNum * 86_400_000)
  const y = d.getUTCFullYear()
  const m = String(d.getUTCMonth() + 1).padStart(2, '0')
  const day = String(d.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  return utcDayNumberToDateKey(dateKeyToUtcDayNumber(dateKey) + deltaDays)
}

export function getDayOfWeekFromKey(dateKey: string): number {
  const { year, month, day } = parseDateKeyParts(dateKey)
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay()
}

function getMondayUtcDayNumber(dateKey: string): number {
  const dayNum = dateKeyToUtcDayNumber(dateKey)
  const dow = getDayOfWeekFromKey(dateKey)
  const offsetToMonday = (dow + 6) % 7
  return dayNum - offsetToMonday
}

function getDaysInMonth(year: number, month1Based: number): number {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate()
}

export function doesRoutineMatchDate(rule: RecurrenceRuleLike, dateKey: string): boolean {
  if (!rule.start_date || dateKey < rule.start_date) return false

  const interval = Math.max(1, Math.floor(rule.interval || 1))
  const dow = getDayOfWeekFromKey(dateKey)

  if (rule.recurrence_type === 'daily') {
    const diffDays = dateKeyToUtcDayNumber(dateKey) - dateKeyToUtcDayNumber(rule.start_date)
    return diffDays >= 0 && diffDays % interval === 0
  }

  if (rule.recurrence_type === 'weekdays') {
    return dow >= 1 && dow <= 5
  }

  if (rule.recurrence_type === 'weekly') {
    const allowedDays =
      rule.weekdays.length > 0 ? rule.weekdays : [getDayOfWeekFromKey(rule.start_date)]
    if (!allowedDays.includes(dow)) return false
    if (interval === 1) return true
    const diffWeeks = Math.floor(
      (getMondayUtcDayNumber(dateKey) - getMondayUtcDayNumber(rule.start_date)) / 7
    )
    return diffWeeks >= 0 && diffWeeks % interval === 0
  }

  if (rule.recurrence_type === 'monthly') {
    const startParts = parseDateKeyParts(rule.start_date)
    const targetParts = parseDateKeyParts(dateKey)
    const diffMonths =
      (targetParts.year - startParts.year) * 12 + (targetParts.month - startParts.month)
    if (diffMonths < 0 || diffMonths % interval !== 0) return false
    const desiredDay = Math.max(1, Math.min(31, rule.month_day ?? startParts.day))
    const clampedDay = Math.min(desiredDay, getDaysInMonth(targetParts.year, targetParts.month))
    return targetParts.day === clampedDay
  }

  return false
}

function formatOrdinal(day: number): string {
  const mod100 = day % 100
  if (mod100 >= 11 && mod100 <= 13) return `${day}th`
  const mod10 = day % 10
  if (mod10 === 1) return `${day}st`
  if (mod10 === 2) return `${day}nd`
  if (mod10 === 3) return `${day}rd`
  return `${day}th`
}

export function formatRecurrenceSummary(rule: RecurrenceRuleLike): string {
  const interval = Math.max(1, Math.floor(rule.interval || 1))

  if (rule.recurrence_type === 'daily') {
    return interval === 1 ? 'Every day' : `Every ${interval} days`
  }

  if (rule.recurrence_type === 'weekdays') {
    return 'Weekdays (Mon–Fri)'
  }

  if (rule.recurrence_type === 'weekly') {
    const order = [1, 2, 3, 4, 5, 6, 0]
    const rawDays =
      rule.weekdays.length > 0 ? rule.weekdays : [getDayOfWeekFromKey(rule.start_date)]
    const sorted = Array.from(new Set(rawDays)).sort((a, b) => order.indexOf(a) - order.indexOf(b))
    const names = sorted.map((d) => WEEKDAY_SHORT_NAMES[d] ?? '').filter(Boolean)

    if (interval === 1) {
      if (names.length === 7) return 'Every day'
      if (names.length === 1) return `Every ${names[0]}`
      return `Weekly · ${names.join(', ')}`
    }
    return `Every ${interval} wks · ${names.join(', ')}`
  }

  const startParts = parseDateKeyParts(rule.start_date)
  const dayNum = Math.max(1, Math.min(31, rule.month_day ?? startParts.day))
  if (interval === 1) {
    return `Monthly · ${formatOrdinal(dayNum)}`
  }
  return `Every ${interval} mos · ${formatOrdinal(dayNum)}`
}

export function getNextMatchingDateKey(
  rule: RecurrenceRuleLike,
  fromDateKey: string,
  maxLookaheadDays = 370
): string | null {
  for (let offset = 0; offset <= maxLookaheadDays; offset += 1) {
    const candidate = addDaysToDateKey(fromDateKey, offset)
    if (doesRoutineMatchDate(rule, candidate)) {
      return candidate
    }
  }
  return null
}

export function formatTime24To12(time24: string | null): string | null {
  if (!time24) return null
  const [hh, mm] = time24.split(':').map(Number)
  if (Number.isNaN(hh) || Number.isNaN(mm)) return null
  const period = hh >= 12 ? 'PM' : 'AM'
  const hour12 = hh % 12 === 0 ? 12 : hh % 12
  return `${hour12}:${String(mm).padStart(2, '0')} ${period}`
}
