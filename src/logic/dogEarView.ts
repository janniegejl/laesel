// What is shown of the dog-ears: search, order, the large quote and the people.
import type { DogEar, StoredBook } from './types'

/** A quote longer than this is only shown large when there is no shorter one. */
const SHORT_QUOTE = 320

/** Accents are taken off and case is ignored, but å stays a letter of its own, as in the old app. */
const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/(?!\u030A)[\u0300-\u036F]/g, '')
    .normalize('NFC')
    .toLowerCase()

export function searchDogEars(dogEars: readonly DogEar[], books: readonly StoredBook[], query: string): DogEar[] {
  const needle = fold(query.trim())
  if (!needle) return [...dogEars]
  const about = new Map(books.map(({ id, title, author = '' }) => [id, [title, author]]))
  return dogEars.filter(({ bookId, text = '', characterName = '' }) =>
    [text, characterName, ...(about.get(bookId) ?? [])].some((value) => fold(value).includes(needle)),
  )
}

/** A number that looks drawn by lot, from the letters of the id and the draw. */
function lot(id: string, draw: string): number {
  let sum = 0
  for (const letter of `${draw}${id}${draw}`) sum = (sum * 31 + (letter.codePointAt(0) ?? 0)) % 1_000_003
  return sum
}

/** Mixed, and the same for as long as the draw is. */
export const mixed = <Item extends { id: string }>(items: readonly Item[], draw: string): Item[] =>
  items.toSorted((a, b) => lot(a.id, draw) - lot(b.id, draw))

/** `not` is the one that is shown now, when she asks for another. */
export function largeQuoteOf(dogEars: readonly DogEar[], draw: string, not?: string): DogEar | undefined {
  const quotes = dogEars.filter(({ kind, text }) => kind === 'quote' && text)
  const short = quotes.filter(({ text = '' }) => text.length <= SHORT_QUOTE)
  const pool = mixed(short.length > 0 ? short : quotes, draw)
  return pool.find(({ id }) => id !== not) ?? pool[0]
}

export const sameName = (name: string) => name.trim().toLowerCase()

export interface Person {
  bookId: string
  name: string
  /** What she wrote about them, by page. */
  notes: DogEar[]
  /** How many quotes are theirs. */
  quotes: number
}

/** One for each name in each book, whether it was written as a person or only as the one who says a quote. */
export function galleryOf(dogEars: readonly DogEar[]): Person[] {
  const people = new Map<string, Person>()
  // The notes come first, so the name is spelled as she wrote it there.
  const ordered = dogEars.toSorted((a, b) => Number(a.kind !== 'character') - Number(b.kind !== 'character'))
  for (const dogEar of ordered) {
    const { bookId, kind, characterName = '' } = dogEar
    if (kind === 'note' || !characterName.trim()) continue
    const key = JSON.stringify([bookId, sameName(characterName)])
    const person = people.get(key) ?? { bookId, name: characterName.trim(), notes: [], quotes: 0 }
    if (kind === 'character') person.notes.push(dogEar)
    else person.quotes += 1
    people.set(key, person)
  }
  for (const { notes } of people.values()) notes.sort((a, b) => (a.page ?? Infinity) - (b.page ?? Infinity))
  return [...people.values()].toSorted((a, b) => a.bookId.localeCompare(b.bookId) || a.name.localeCompare(b.name, 'da'))
}

/**
 * The other dog-ears of a person whose name she has corrected. None when the new name is another person in the book:
 * then she has moved one text to them, and everything else stays where it is.
 */
export function renamed(
  others: readonly DogEar[],
  { bookId, from, to }: { bookId: string; from: string; to: string },
): { before: DogEar; after: DogEar }[] {
  if (!from.trim() || !to.trim() || from.trim() === to.trim()) return []
  const isAnother =
    sameName(from) !== sameName(to) &&
    others.some((one) => one.bookId === bookId && sameName(one.characterName ?? '') === sameName(to))
  if (isAnother) return []
  return others
    .filter((one) => one.bookId === bookId && sameName(one.characterName ?? '') === sameName(from))
    .map((before) => ({ before, after: { ...before, characterName: to.trim() } }))
}
