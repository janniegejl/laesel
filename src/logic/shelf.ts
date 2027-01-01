// The order of books, and how far one has been read.
import type { Book } from './types'

export type SortOrder = 'date' | 'title' | 'author' | 'favorite'

type Compare = (a: Book, b: Book) => number

/** Danish order, so æ, ø and å come after z. */
const inDanish = (a: string, b: string) => a.localeCompare(b, 'da')

const byTitle: Compare = (a, b) => inDanish(a.title, b.title)

/** When the book was last read, or started when it is not finished. */
const dateOf = ({ finished, started }: Book) => finished || started || ''
const latestFirst: Compare = (a, b) => dateOf(b).localeCompare(dateOf(a)) || byTitle(a, b)
const readingFirst: Compare = (a, b) => Number(b.status === 'reading') - Number(a.status === 'reading')

const lastName = (author: string) => author.trim().split(/\s+/).at(-1) ?? ''

/** By last name. Books without an author stand last. */
const byAuthor: Compare = ({ author: a = '', title: titleA }, { author: b = '', title: titleB }) =>
  Number(!a) - Number(!b) || inDanish(lastName(a), lastName(b)) || inDanish(a, b) || inDanish(titleA, titleB)

const byFavorite: Compare = (a, b) =>
  Number(b.isFavorite ?? false) - Number(a.isFavorite ?? false) || (b.rating ?? 0) - (a.rating ?? 0)

const ORDERS: Readonly<Record<Exclude<SortOrder, 'date'>, Compare>> = {
  title: byTitle,
  author: byAuthor,
  favorite: byFavorite,
}

/** A new list. Books that are equal in the chosen order keep the latest read first. */
export function sortBooks<Item extends Book>(books: readonly Item[], order: SortOrder): Item[] {
  if (order === 'date') return books.toSorted((a, b) => readingFirst(a, b) || latestFirst(a, b))
  return books.toSorted(latestFirst).sort(ORDERS[order])
}

/** Null when the number of pages is unknown. */
export function progressPercent({ pages, currentPage = 0, isAudiobook }: Book): number | null {
  // The app she listens in knows how far she is.
  return pages && !isAudiobook ? Math.min(100, Math.round((currentPage / pages) * 100)) : null
}
