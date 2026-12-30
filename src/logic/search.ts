// Search in the books on the shelf.
import type { Book } from './types'

/** The word the user sees for each genre, which is what they search for. */
export type GenreNames = Readonly<Record<Exclude<NonNullable<Book['genre']>, 'other'>, string>>

export interface BookFilter {
  status: Book['status'] | 'all'
  query: string
  genreNames: GenreNames
}

/**
 * The old app's folding: accents and the ring of å are taken off and case is ignored.
 * So "aen" finds a title with å, but "o" does not find ø, which is a letter of its own.
 */
const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()

const genreOf = ({ genre = '', customGenre }: Book, names: GenreNames) =>
  genre === 'other' ? customGenre : names[genre]

/** The books with the status whose title, author, country or genre holds the query. The order is kept. */
export function filterBooks<Item extends Book>(
  books: readonly Item[],
  { status, query, genreNames }: BookFilter,
): Item[] {
  const needle = fold(query.trim().toLowerCase())
  return books.filter((book) => {
    if (status !== 'all' && book.status !== status) return false
    return fold([book.title, book.author, book.country, genreOf(book, genreNames)].join(' ')).includes(needle)
  })
}
