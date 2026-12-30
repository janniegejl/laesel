// Which books belong to which year. A book can be read several times, and belongs to every year it was read.
import { yearOf } from './dates'
import type { Book } from './types'

/**
 * A book as it was at one of the times it was read, with that time's status and dates. Only for showing.
 * Never save it: look the book up by its id first, or the other dates are lost.
 */
export type Reading = Book & {
  /** 0 the first time the book is read, higher when it is read again. */
  rereadNumber: number
}

/** One entry for each time the book has been read, oldest first. What is going on now stands last. */
function readingsOf(book: Book): Reading[] {
  const earlierReads = book.readBefore ? 1 : 0
  const readings: Book[] = (book.previousReads ?? []).map(({ started = '', finished = '' }) => ({
    ...book,
    status: 'read',
    started,
    finished,
  }))
  if (readings.length > 0 && book.status === 'read') readings.push(book)
  // As in the old app, where a book without the field is sorted as the text "undefined", so last.
  readings.sort((a, b) => String(a.finished).localeCompare(String(b.finished)))
  if (readings.length === 0 || book.status !== 'read') readings.push(book)
  return readings.map((reading, index) => ({ ...reading, rereadNumber: index + earlierReads }))
}

/** The years in which a book was finished, newest first. */
export function availableYears(books: readonly Book[]): number[] {
  const years = books
    .flatMap(readingsOf)
    .filter(({ status }) => status === 'read')
    .map(({ finished = '' }) => yearOf(finished))
  return [...new Set(years.filter((year) => year !== null))].sort((a, b) => b - a)
}

/** The chosen year if it still has books, otherwise the newest with a read book, so 1 January is not empty. */
export function shownYear(books: readonly Book[], chosen: number | 'all' | null, today: string): number | 'all' {
  const years = availableYears(books)
  const isKept = chosen === 'all' || (chosen !== null && years.includes(chosen))
  return isKept ? chosen : (years[0] ?? Number(today.slice(0, 4)))
}

/**
 * The books of a year: the latest time each was read in it, and the book itself when it is being read or
 * wished for and the year is the newest. A read book without a date belongs to the newest year.
 */
export function booksInYear(books: readonly Book[], year: number | 'all'): Reading[] {
  const newest = availableYears(books)[0]
  // Without a single finished year, the year asked about counts as the newest.
  const isNewest = year === 'all' || year === (newest ?? year)
  const wasReadThen = ({ status, finished = '' }: Book) =>
    status === 'read' && (year === 'all' || (yearOf(finished) ?? newest ?? year) === year)

  return books.flatMap((book) => {
    const readings = readingsOf(book)
    const read = readings.findLast(wasReadThen)
    const current = book.status !== 'read' && isNewest ? readings.at(-1) : undefined
    return [read, current].filter((reading) => reading !== undefined)
  })
}

/** For a shelf, where a book that is being read again stands once: as it is now. */
export function oncePerBook<Item extends Book>(books: readonly Item[]): Item[] {
  const current = new Set(books.filter(({ status }) => status !== 'read').map(({ id }) => id))
  return books.filter(({ id, status }) => status !== 'read' || !current.has(id))
}
