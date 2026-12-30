// The figures of Bogholderi, all worked out from the books. Nothing of it is saved.
import { yearOf } from './dates'
import type { GenreNames } from './search'
import type { Book, Goals } from './types'
import { availableYears, booksInYear, type Reading } from './years'

const DEFAULT_GOAL = 24
/** More countries than this, and the smallest are named beside the columns instead. */
const ALL_COUNTRIES = 7
const SOME_COUNTRIES = 6
const TOP_GENRES = 6
const TOP_BOOKS = 5

export interface Count {
  name: string
  count: number
}

export interface Stats {
  read: number
  pages: number
  /** The average of the books with stars, or null when none has any. */
  rating: number | null
  /** Read books of all years, each once. */
  allRead: number
  reading: number
  /** The twelve months of a year, named 1 to 12, or each year under all years. */
  periods: Count[]
  withoutMonth: number
  genders: Count[]
  genres: Count[]
  countries: Count[]
  top: Reading[]
}

/** The years that can be chosen: this one also before anything is read in it. */
export const statYears = (books: readonly Book[], today: string): number[] =>
  [...new Set([Number(today.slice(0, 4)), ...availableYears(books)])].toSorted((a, b) => b - a)

export const goalOf = (goals: Goals | null, year: number): number =>
  goals?.goalsByYear?.[String(year)] ?? goals?.currentGoal ?? DEFAULT_GOAL

/** Largest first, then by name. */
function counted(names: readonly string[]): Count[] {
  const counts = new Map<string, number>()
  for (const name of names) if (name) counts.set(name, (counts.get(name) ?? 0) + 1)
  return [...counts]
    .map(([name, count]) => ({ name, count }))
    .toSorted((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'da'))
}

const readIn = (books: readonly Book[], year: number | 'all') =>
  booksInYear(books, year).filter(({ status }) => status === 'read')

/** A rereading counts in the year it was read, so all years are added up from each of them. */
function periodsOf(books: readonly Book[], year: number | 'all', read: readonly Reading[]): Count[] {
  if (year === 'all') {
    return availableYears(books)
      .toSorted((a, b) => a - b)
      .map((one) => ({ name: String(one), count: readIn(books, one).length }))
  }
  return Array.from({ length: 12 }, (_, at) => ({
    name: String(at + 1),
    count: read.filter(({ finished = '' }) => Number(finished.slice(5, 7)) === at + 1 && yearOf(finished) === year)
      .length,
  }))
}

export function statsOf(books: readonly Book[], year: number | 'all', genreNames: GenreNames): Stats {
  const read = readIn(books, year)
  const rated = read.filter(({ rating = 0 }) => rating > 0)
  const periods = periodsOf(books, year, read)
  const genreOf = ({ genre = '', customGenre = '' }: Book) =>
    genre === 'other' ? customGenre.trim() : genre && genreNames[genre]
  return {
    read: read.length,
    pages: read.reduce((sum, { pages = 0 }) => sum + pages, 0),
    rating: rated.length > 0 ? rated.reduce((sum, { rating = 0 }) => sum + rating, 0) / rated.length : null,
    allRead: readIn(books, 'all').length,
    reading: books.filter(({ status }) => status === 'reading').length,
    periods,
    withoutMonth: year === 'all' ? 0 : read.length - periods.reduce((sum, { count }) => sum + count, 0),
    genders: counted(read.map(({ authorGender = '' }) => authorGender)),
    genres: counted(read.map(genreOf)).slice(0, TOP_GENRES),
    countries: counted(read.flatMap(({ country = '' }) => country.split('/').map((one) => one.trim()))),
    top: rated
      .toSorted((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || (b.finished ?? '').localeCompare(a.finished ?? ''))
      .slice(0, TOP_BOOKS),
  }
}

/** Which countries get a column, and which are only named. `countries` is sorted, largest first. */
export function countryBars(countries: readonly Count[]): { bars: Count[]; rest: Count[] } {
  if (countries.length <= ALL_COUNTRIES) return { bars: [...countries], rest: [] }
  // Those with as many books as the first one left out are left out too, unless nothing would be left.
  const limit = countries[SOME_COUNTRIES]?.count ?? 0
  const above = countries.slice(0, SOME_COUNTRIES).filter(({ count }) => count > limit)
  const bars = above.length > 0 ? above : countries.slice(0, SOME_COUNTRIES)
  return { bars, rest: countries.slice(bars.length) }
}
