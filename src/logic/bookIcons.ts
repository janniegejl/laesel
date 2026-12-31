// The small icons under a book: what she has written about it.
import type { Book, DogEar } from './types'

export type BookText = 'summary' | 'review' | 'companionNotes'
export type BookIcon = { kind: BookText | 'back' } | { kind: DogEar['kind']; count: number }

const TEXTS: readonly BookText[] = ['summary', 'review', 'companionNotes']
const DOG_EARS: readonly DogEar['kind'][] = ['quote', 'note', 'character']

/** The "&" is also there for a book with companions and nothing written about them. */
export function bookIcons(book: Book, dogEars: readonly DogEar[], hasCompanions = false): BookIcon[] {
  const own = dogEars.filter(({ bookId }) => bookId === book.id)
  return [
    ...TEXTS.filter((field) => book[field]?.trim() || (field === 'companionNotes' && hasCompanions)).map((kind) => ({
      kind,
    })),
    ...DOG_EARS.map((kind) => ({ kind, count: own.filter((ear) => ear.kind === kind).length })).filter(
      ({ count }) => count > 0,
    ),
    // Turns the book around, when there is something on its back.
    ...([book.summary, book.publisher, book.isbn].some((value) => value?.trim()) ? [{ kind: 'back' as const }] : []),
  ]
}
