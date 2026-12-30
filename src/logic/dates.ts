// Dates are text: empty, only a year, or YYYY-MM-DD. Nothing here reads the clock.
import type { Book } from './types'

const FULL_DATE = /^(\d{4})-(\d\d)-(\d\d)$/
/** What can be typed when only the year is known. */
const TYPED_YEAR = /^(19|20)\d\d$/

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

/** Null when the value holds no year. */
export function yearOf(value: string): number | null {
  return Number(value.slice(0, 4)) || null
}

export interface DatesToCheck {
  started: string
  finished: string
  status: Book['status']
  today: string
  /** The book was saved as read before this change, so an empty finish date is not filled in with today. */
  wasRead?: boolean
}

export type DateProblem = 'finished-before-started' | 'invalid-year'

/** A finish date that is not a whole date is a year the user has typed. */
export function validateDates({ started, finished, status, today, wasRead }: DatesToCheck): 'ok' | DateProblem {
  if (status === 'want') return 'ok'
  const onlyYear = finished !== '' && !FULL_DATE.test(finished)
  if (onlyYear && !(TYPED_YEAR.test(finished) && Number(finished) <= Number(today.slice(0, 4)))) return 'invalid-year'
  // The form saves today as the finish date of a newly read book, so that is what is judged.
  const end = finished || (status === 'read' && !wasRead ? today : '')
  const earliest = onlyYear ? started.slice(0, 4) : started
  return started && end && end < earliest ? 'finished-before-started' : 'ok'
}
