// The help when a book is written in: what is on the shelf already.
import type { Book } from './types'

/** Accents and case are all the same, and so is the space around. */
const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()

export interface Suggestion {
  value: string
  /** How many books on the shelf have it. */
  count: number
}

const valuesOf = (book: Book, field: 'author' | 'country') =>
  (field === 'country' ? (book.country ?? '').split('/') : [book.author ?? '']).map((value) => value.trim())

/** Those where a word begins as what is typed, the most used first. Not what is typed already. */
export function suggestionsFor(books: readonly Book[], field: 'author' | 'country', typed: string): Suggestion[] {
  const needle = fold(typed)
  if (needle === '') return []
  const counts = new Map<string, number>()
  for (const book of books) {
    for (const value of valuesOf(book, field)) if (value) counts.set(value, (counts.get(value) ?? 0) + 1)
  }
  return [...counts]
    .filter(([value]) => value !== typed.trim() && ` ${fold(value)}`.includes(` ${needle}`))
    .map(([value, count]) => ({ value, count }))
    .toSorted((a, b) => b.count - a.count || a.value.localeCompare(b.value, 'da'))
}

/** The country and the gender of an author, from the books on the shelf. */
export function detailsOf(books: readonly Book[], author: string): Pick<Book, 'country' | 'authorGender'> {
  const own = books.filter((book) => book.author === author)
  const country = own.find((book) => book.country)?.country
  const authorGender = own.find((book) => book.authorGender)?.authorGender
  return { ...(country && { country }), ...(authorGender && { authorGender }) }
}

/** How the author is written on the shelf, when that is another way than here. */
export function spelledOnShelf(books: readonly Book[], author: string): string | null {
  const wanted = fold(author)
  if (wanted === '' || books.some((book) => book.author === author.trim())) return null
  return books.find((book) => fold(book.author ?? '') === wanted)?.author ?? null
}

/** The books where a word in the title or in the author's name begins as what is typed, by title. */
export function booksFor<Item extends Book>(books: readonly Item[], typed: string): Item[] {
  const needle = fold(typed)
  return books
    .filter((book) => ` ${fold(book.title)} ${fold(book.author ?? '')}`.includes(` ${needle}`))
    .toSorted((a, b) => a.title.localeCompare(b.title, 'da'))
}

export const bookWithTitle = <Item extends Book>(books: readonly Item[], title: string): Item | undefined =>
  fold(title) === '' ? undefined : books.find((book) => fold(book.title) === fold(title))
