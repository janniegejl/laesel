import type { Book } from '../data/books'

export type SortKey = 'title' | 'author' | 'finishedAt'

/** Books without the value go last. See issue #123. */
export function sortBooks(books: readonly Book[], key: SortKey): Book[] {
  return books.toSorted((a, b) => (a[key] ?? '\uffff').localeCompare(b[key] ?? '\uffff', 'da'))
}

export function matches(book: Book, query: string): boolean {
  const wanted = query.trim().toLowerCase()
  return [book.title, book.author].some((text) => text.toLowerCase().includes(wanted))
}

export function averageRating(books: readonly Book[]): number | undefined {
  const ratings = books.map((book) => book.rating).filter((rating) => rating !== undefined)
  if (ratings.length === 0) return undefined
  return ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length
}
