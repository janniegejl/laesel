import { expect, it } from 'vitest'
import { changesToSave, newDraft, writeCompanion } from '../../src/logic/bookForm'
import { companionsOf } from '../../src/logic/companions'
import type { StoredBook } from '../../src/logic/types'

const book = (id: string, title: string, more: Partial<StoredBook> = {}): StoredBook => ({
  id,
  title,
  status: 'read',
  ...more,
})
const titlesFor = (id: string, books: StoredBook[]) =>
  companionsOf(books)
    .get(id)
    ?.map(({ title }) => title) ?? []

it('goes both ways, also for a title that stands in the old notes', () => {
  const books = [
    book('a', 'Haven', { companionIds: ['b', 'gone'] }),
    book('b', 'Fyret'),
    book('c', 'Vinter: en fortælling', { companionNotes: '"Haven" (lånt), og en anden' }),
    book('d', 'Sol', { companionNotes: 'Vinter' }),
  ]
  expect(titlesFor('a', books)).toEqual(['Fyret', 'Vinter: en fortælling'])
  expect(titlesFor('b', books)).toEqual(['Haven'])
  expect(titlesFor('c', books)).toEqual(['Haven', 'Sol'])
})

it('does not come back when it is said no to, whichever of the two said it', () => {
  const books = [
    book('a', 'Haven', { companionIds: ['b'], excludedCompanionIds: ['c'] }),
    book('b', 'Fyret', { excludedCompanionIds: ['a'] }),
    book('c', 'Vinter', { companionNotes: 'Haven' }),
  ]
  expect([...companionsOf(books).values()].flat()).toEqual([])
})

it('saves a chosen book and a removed one, and nothing when neither is touched', () => {
  const stored = book('a', 'Haven', { companionIds: ['b'], excludedCompanionIds: ['c'] })
  const draft = newDraft(stored, '2026-05-01')
  expect(changesToSave(draft, stored)).toEqual({})
  const changed = writeCompanion(writeCompanion(draft, 'c', true), 'b', false)
  expect(changesToSave(changed, stored)).toEqual({ companionIds: ['c'], excludedCompanionIds: ['b'] })
})
