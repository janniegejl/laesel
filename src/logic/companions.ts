// Books that are like each other. A pair goes both ways: chosen on one of the two, or named in the notes from
// the old app. Said no to on one of the two, it stays away.
import type { StoredBook } from './types'

/** The title without what comes after a dash or a colon. */
const mainTitle = (title: string) => title.split(/\s[–-]\s|:\s/)[0] ?? title

/** The notes are free text, with titles set apart by commas, lines or "og". */
function namesIn(notes: string): (title: string) => boolean {
  const all = notes.toLowerCase()
  if (all.trim() === '') return () => false
  const parts = new Set(
    all.split(/[,;\n]|\sog\s/).map((part) =>
      part
        .replaceAll(/\([^()]*\)/g, '')
        .replaceAll(/["“”'»«]/g, '')
        .replace(/\.$/, '')
        .trim(),
    ),
  )
  // A short title is too likely to be part of another word, so it must stand by itself.
  return (title) =>
    [title, mainTitle(title)]
      .map((one) => one.toLowerCase())
      .some((one) => parts.has(one) || (one.length > 5 && all.includes(one)))
}

/** For each book that has any, those that go with it, by title. */
export function companionsOf(books: readonly StoredBook[]): Map<string, StoredBook[]> {
  const byId = new Map(books.map((book) => [book.id, book]))
  const refusals = new Set(books.flatMap((book) => (book.excludedCompanionIds ?? []).map((id) => `${book.id} ${id}`)))
  const pairs = new Map<string, Set<StoredBook>>()
  const join = (one: StoredBook, other: StoredBook) => {
    if (one.id === other.id || [`${one.id} ${other.id}`, `${other.id} ${one.id}`].some((pair) => refusals.has(pair)))
      return
    pairs.set(one.id, (pairs.get(one.id) ?? new Set()).add(other))
    pairs.set(other.id, (pairs.get(other.id) ?? new Set()).add(one))
  }
  for (const book of books) {
    for (const id of book.companionIds ?? []) {
      const other = byId.get(id)
      if (other) join(book, other)
    }
    const names = namesIn(book.companionNotes ?? '')
    for (const other of books) if (names(other.title)) join(book, other)
  }
  return new Map(
    [...pairs].map(([id, others]) => [id, [...others].toSorted((a, b) => a.title.localeCompare(b.title, 'da'))]),
  )
}
