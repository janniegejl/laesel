// What Min bogreol shows: the books of the chosen year, or of all years while something is typed in the search.
import { yearOf } from './dates'
import { filterBooks, type BookFilter, type GenreNames } from './search'
import { sortBooks, type SortOrder } from './shelf'
import type { Book } from './types'
import { availableYears, booksInYear, shownYear, type Reading } from './years'

export interface ShelfChoice {
  /** Null until she has chosen, and for the newest year, so the shelf follows into a new one. */
  year: number | 'all' | null
  status: BookFilter['status']
  query: string
}
/** Copy it before it is changed: a page that wrote in it would show one user what another had searched for. */
export const START: Readonly<ShelfChoice> = Object.freeze({ year: null, status: 'all', query: '' })

/** Shows all of the year, whatever was searched for. */
export const chooseYear = (books: readonly Book[], year: number | 'all'): ShelfChoice => ({
  ...START,
  year: availableYears(books).indexOf(Number(year)) === 0 ? null : year,
})

/** A book that has just been read must be seen on the shelf, also when she was looking at an earlier year. */
export function afterSaving(choice: ShelfChoice, { status, finished = '' }: Pick<Book, 'status' | 'finished'>) {
  const isLater = typeof choice.year === 'number' && status === 'read' && (yearOf(finished) ?? 0) > choice.year
  return isLater ? { ...choice, year: null } : choice
}

export interface ShelfView {
  year: number | 'all'
  years: number[]
  /** For the shelf at the top, which the filter and the search do not touch. */
  spines: Reading[]
  /** The read books of the other years, newest first. None under all years. */
  stacks: { year: number; books: Reading[] }[]
  counts: Record<BookFilter['status'], number>
  reading: Reading[]
  read: Reading[]
  want: Reading[]
  isSearching: boolean
  /** Nothing matches the filter and the search. */
  isEmpty: boolean
}

export interface ShelfOptions {
  /** Only for the books that are read. */
  order: SortOrder
  today: string
  genreNames: GenreNames
}

export function shelfView(
  books: readonly Book[],
  { year: chosen, status, query }: ShelfChoice,
  { order, today, genreNames }: ShelfOptions,
): ShelfView {
  const year = shownYear(books, chosen, today)
  const isSearching = query.trim() !== ''
  const spines = booksInYear(books, year)
  const all = isSearching ? booksInYear(books, 'all') : spines
  const countOf = (wanted: Book['status']) => all.filter((book) => book.status === wanted).length
  const found = filterBooks(all, { status, query, genreNames })
  const withStatus = (wanted: Book['status'], sortOrder: SortOrder) =>
    sortBooks(
      found.filter((book) => book.status === wanted),
      sortOrder,
    )
  const stacks =
    year === 'all'
      ? []
      : availableYears(books)
          .filter((other) => other !== year)
          .map((other) => ({ year: other, books: booksInYear(books, other).filter((book) => book.status === 'read') }))
  return {
    year,
    years: availableYears(books),
    stacks,
    spines,
    counts: {
      // A book that is being read again stands here twice, and is still one book.
      all: new Set(all.map(({ id }) => id)).size,
      reading: countOf('reading'),
      read: countOf('read'),
      want: countOf('want'),
    },
    reading: withStatus('reading', 'date'),
    read: withStatus('read', order),
    want: withStatus('want', 'date'),
    isSearching,
    isEmpty: found.length === 0,
  }
}

export type Lead = { kind: 'start' } | { kind: 'year'; year: number } | { kind: 'this-year'; count: number }

/** The line under the name: an earlier year she looks at, or how much she has read in the calendar year. */
export function leadOf(books: readonly Book[], shown: number | 'all', today: string): Lead {
  const newest = availableYears(books)[0]
  if (books.length > 0 && shown !== 'all' && newest !== undefined && shown !== newest) {
    return { kind: 'year', year: shown }
  }
  const thisYear = Number(today.slice(0, 4))
  const isReadNow = ({ status, finished = '' }: Book) => status === 'read' && yearOf(finished) === thisYear
  const count = booksInYear(books, thisYear).filter(isReadNow).length
  return count > 0 ? { kind: 'this-year', count } : { kind: 'start' }
}
