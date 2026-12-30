// Dates are text: empty, only a year, or YYYY-MM-DD. Nothing here reads the clock.
import type { Book } from './types'

const FULL_DATE = /^(\d{4})-(\d\d)-(\d\d)$/
/** What can be typed when only the year is known. */
const TYPED_YEAR = /^(19|20)\d\d$/
/** Someone who writes "26" in a date field gets the year 0026. */
const hasRealYear = (value: string) => /^[1-9]\d{3}(-|$)/.test(value)

const monthFormat = new Intl.DateTimeFormat('da-DK', { month: 'short', timeZone: 'UTC' })
/** The old app writes the Danish short month names without the full stop. */
const monthName = (month: number) => monthFormat.format(Date.UTC(2000, month - 1, 1)).replace('.', '')

/** A whole date with day and month name, a year as it is, and nothing for an empty value. */
export function formatDate(value: string): string {
  const [, year, month, day] = FULL_DATE.exec(value) ?? []
  if (!year) return value
  const isMonth = Number(month) >= 1 && Number(month) <= 12
  return isMonth ? `${Number(day)}. ${monthName(Number(month))} ${year}` : year
}

const twoDigits = (value: number) => String(value).padStart(2, '0')
/** The date where she is, and not the one in Greenwich, which is yesterday for the first hours after midnight. */
export const toDateText = (now: Date): string =>
  `${now.getFullYear()}-${twoDigits(now.getMonth() + 1)}-${twoDigits(now.getDate())}`

/** Null when the value holds no year. */
export function yearOf(value: string): number | null {
  return Number(value.slice(0, 4)) || null
}

export interface DatesToCheck {
  started: string
  finished: string
  status: Book['status']
  today: string
}

export type DateProblem = 'finished-before-started' | 'invalid-year'
export type DateField = 'started' | 'finished'

export const isWholeDate = (value: string) => FULL_DATE.test(value)
/** Only the year is known, and not the date. */
export const isOnlyYear = (value: string) => value !== '' && value.length <= 4

/** A finish date that is not a whole date is a year the user has typed. Looks only at what is there, never at what is missing. */
export function validateDates({
  started,
  finished,
  status,
  today,
}: DatesToCheck): Partial<Record<DateField, DateProblem>> {
  if (status === 'want') return {}
  const problems: Partial<Record<DateField, DateProblem>> = {}
  if (started && !hasRealYear(started)) problems.started = 'invalid-year'
  const isTyped = TYPED_YEAR.test(finished) && Number(finished) <= Number(today.slice(0, 4))
  if (finished && !(FULL_DATE.test(finished) ? hasRealYear(finished) : isTyped)) problems.finished = 'invalid-year'
  if (Object.keys(problems).length > 0) return problems
  // A year alone comes before every date in it, which is right for a start but not for a finish.
  const earliest = isOnlyYear(finished) ? started.slice(0, 4) : started
  return started && finished && finished < earliest ? { finished: 'finished-before-started' } : {}
}
