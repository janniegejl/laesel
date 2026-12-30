// The shelf with only some of the books: an author, a country, the book club, a month, a gender or a genre.
import { yearOf } from './dates'
import type { GenreNames } from './search'
import type { Book } from './types'
import { booksInYear, oncePerBook, type Reading } from './years'

const KINDS = ['author', 'country', 'club', 'month', 'gender', 'genre'] as const
export type FilterKind = (typeof KINDS)[number]

export interface ShelfFilter {
  by: FilterKind
  /** The name, the month as 1 to 12, or nothing for the book club. */
  value: string
  year: number | 'all'
}

/** Null when the address holds no filter. */
export function filterFrom({ by, value, year }: Record<string, unknown>): ShelfFilter | null {
  const kind = KINDS.find((one) => one === by)
  const text = typeof value === 'string' ? value : ''
  if (kind === undefined || (kind !== 'club' && text === '')) return null
  return { by: kind, value: text, year: Number.isInteger(Number(year)) && year ? Number(year) : 'all' }
}

const fold = (text: string) => text.trim().toLocaleLowerCase('da')

/** What one book has of a kind. A book can have two countries. */
function valuesOf(book: Book, by: FilterKind, year: number | 'all', genreNames: GenreNames): string[] {
  const { author = '', country = '', authorGender = '', genre = '', customGenre = '', finished = '' } = book
  switch (by) {
    case 'author':
      return [author]
    case 'country':
      return country.split('/')
    case 'club':
      return book.isBookClub ? [''] : []
    case 'month':
      return String(yearOf(finished)) === String(year) && finished.length > 4
        ? [String(Number(finished.slice(5, 7)))]
        : []
    case 'gender':
      return [authorGender]
    case 'genre':
      return [genre === 'other' ? customGenre : genre && genreNames[genre]]
  }
}

/** An author and the book club are all of her books. The rest are those of the figures: read ones of the year. */
function readingsFor(books: readonly Book[], { by, year }: ShelfFilter): Reading[] {
  if (by === 'author' || by === 'club') return oncePerBook(booksInYear(books, 'all'))
  const readings = booksInYear(books, year)
  // A country also has the book she is reading.
  return readings.filter(({ status }) => status === 'read' || (by === 'country' && status === 'reading'))
}

export function booksMatching(books: readonly Book[], filter: ShelfFilter, genreNames: GenreNames): Reading[] {
  const wanted = fold(filter.value)
  return readingsFor(books, filter).filter((book) =>
    valuesOf(book, filter.by, filter.year, genreNames).some((value) => fold(value) === wanted),
  )
}

/** For the quiet line: the other values of the same kind, the most used first. Not for an author or the club. */
export function otherValues(books: readonly Book[], filter: ShelfFilter, genreNames: GenreNames): string[] {
  const { by, year } = filter
  if (by === 'author' || by === 'club') return []
  const counts = new Map<string, number>()
  for (const book of readingsFor(books, filter)) {
    for (const value of valuesOf(book, by, year, genreNames).map((one) => one.trim())) {
      if (value) counts.set(value, (counts.get(value) ?? 0) + 1)
    }
  }
  const values = [...counts.keys()]
  if (by === 'month') return values.toSorted((a, b) => Number(a) - Number(b))
  return values.toSorted((a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0) || a.localeCompare(b, 'da'))
}
