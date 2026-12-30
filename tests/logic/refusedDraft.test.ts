import { describe, expect, it } from 'vitest'
import { changesToSave, findProblems, isDraftDirty } from '../../src/logic/bookForm'
import { refusedDraft } from '../../src/logic/refusedDraft'
import type { StoredBook } from '../../src/logic/types'

const TODAY = '2026-12-30'
const garden: StoredBook = {
  id: 'a',
  title: 'Haven',
  author: 'Ida Lund',
  status: 'read',
  started: '2026-01-05',
  finished: '2026-02-01',
  rating: 4,
  review: 'Gammel',
  addedAt: 1,
}

describe('what the server refused, in the form again', () => {
  it('has her words over the book as it is stored now, and saves only what she changed', () => {
    const changes = { review: 'En lang tanke', author: undefined, finished: '2026-02-03' }
    const stored = { ...garden, rating: 5 }
    const draft = refusedDraft({ book: { ...garden, ...changes }, changes }, stored, TODAY)
    expect(draft.values).toMatchObject({ review: 'En lang tanke', author: '', finished: '2026-02-03', rating: 5 })
    expect(changesToSave(draft, stored)).toEqual(changes)
    expect(draft.isNew).toBe(false)
  })

  it('is a whole new book when the book is gone, without a date that she never wrote', () => {
    const book = { ...garden, review: 'En lang tanke', started: undefined }
    const draft = refusedDraft({ book, changes: { review: 'En lang tanke' } }, undefined, TODAY)
    expect([draft.isNew, isDraftDirty(draft), findProblems(draft, TODAY)]).toEqual([true, true, {}])
    expect(changesToSave(draft, undefined)).toMatchObject({
      title: 'Haven',
      author: 'Ida Lund',
      status: 'read',
      finished: '2026-02-01',
      rating: 4,
      review: 'En lang tanke',
    })
    expect(changesToSave(draft, undefined).started).toBeUndefined()
  })
})
