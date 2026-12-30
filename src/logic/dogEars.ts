// The form for a dog-ear: what stands in it, what is wrong with it, and what is saved.
import { LIMITS } from './limits'
import type { DogEar } from './types'

export type DogEarKind = DogEar['kind']

/** As it stands in the fields. */
export interface DogEarDraft {
  bookId: string
  kind: DogEarKind
  text: string
  name: string
  page: string
}

export const EMPTY_DRAFT: Readonly<DogEarDraft> = { bookId: '', kind: 'quote', text: '', name: '', page: '' }

export type DogEarProblem = 'book' | 'text' | 'name' | 'page'

const isPage = (page: string) => /^[1-9]\d*$/.test(page) && Number(page) <= LIMITS.pages

export function problemOf({ bookId, kind, text, name, page }: DogEarDraft): DogEarProblem | null {
  if (!bookId) return 'book'
  if (kind === 'character') {
    if (!name.trim()) return 'name'
  } else if (!text.trim()) return 'text'
  return page.trim() && !isPage(page.trim()) ? 'page' : null
}

/** Only for a draft without a problem. A field that is not filled in is left out. */
export function toDogEar({ bookId, kind, text, name, page }: DogEarDraft, id: string, addedAt: number): DogEar {
  // A note has nobody who says it.
  const characterName = kind === 'note' ? '' : name.trim()
  return {
    id,
    bookId,
    kind,
    ...(text.trim() && { text: text.trim() }),
    ...(characterName && { characterName }),
    ...(page.trim() && { page: Number(page.trim()) }),
    addedAt,
  }
}

export const draftOf = ({ bookId, kind, text = '', characterName = '', page }: DogEar): DogEarDraft => ({
  bookId,
  kind,
  text,
  name: characterName,
  page: page ? String(page) : '',
})

/** The names that are suggested: each once, from this book. */
export function namesIn(bookId: string, dogEars: readonly DogEar[]): string[] {
  const names = dogEars.filter((dogEar) => dogEar.bookId === bookId).map((dogEar) => dogEar.characterName ?? '')
  return [...new Set(names.filter(Boolean))].toSorted((a, b) => a.localeCompare(b, 'da'))
}
