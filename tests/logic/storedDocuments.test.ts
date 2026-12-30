import { describe, expect, it } from 'vitest'
import { LIMITS } from '../../src/logic/limits'
import { readStoredBook, readStoredDogEar, readStoredGoals, toCopiedBook } from '../../src/logic/storedDocuments'

const book = { id: 'b1', title: 'Fyret', status: 'read', genre: 'other', customGenre: 'Krimi', rating: 4 }

describe('readStoredBook', () => {
  it('gives a book that it knows all of as it is', () => {
    expect(readStoredBook(book)).toStrictEqual({ item: book, newer: {} })
  })

  it.each([
    ['a field', { mood: 'glad' }, {}],
    ['a value in a field with fixed choices', { motif: 'volcano' }, {}],
    ['a kind of value', { rating: { stars: 4 } }, { rating: undefined }],
    ['a name such as __proto__', JSON.parse('{"__proto__": 1}') as object, {}],
    ['a genre, together with her own words for it', { genre: 'poetry' }, { genre: undefined, customGenre: undefined }],
    ['her own words for a genre', { customGenre: ['Krimi'] }, { genre: undefined, customGenre: undefined }],
    ['names inside a field', { size: { w: 1, h: 2, d: 3, weight: 4 } }, { size: { w: 1, h: 2, d: 3 } }],
    [
      'names inside a list',
      { previousReads: [{ finished: '2019' }, { finished: '2020', place: 'Skagen' }] },
      { previousReads: [{ finished: '2019' }, { finished: '2020' }] },
    ],
  ])('does not show %s that it does not know, and gives it beside the book', (_, unknown, seen) => {
    const result = readStoredBook(Object.fromEntries([...Object.entries(book), ...Object.entries(unknown)]))
    expect(result?.item).toEqual({ ...book, ...seen })
    expect(Object.entries(result?.newer ?? {})).toEqual(expect.arrayContaining(Object.entries(unknown)))
  })

  it('shows a text and a list that are longer than this version may write', () => {
    const long = {
      review: 'x'.repeat(LIMITS.longText + 1),
      companionIds: Array.from({ length: 501 }, (_, i) => `c${i}`),
    }
    expect(readStoredBook({ ...book, ...long })).toEqual({ item: { ...book, ...long }, newer: long })
  })

  it.each([{ status: 'paused' }, { status: undefined }, { id: 7 }, { title: '' }])(
    'cannot show one with %o',
    (wrong) => {
      expect(readStoredBook({ ...book, ...wrong })).toBeNull()
    },
  )

  it.each([null, 'text', [book]])('cannot show %o', (data) => {
    expect(readStoredBook(data)).toBeNull()
  })
})

it('needs a known kind of a dog-ear, and nothing of the goals', () => {
  const note = { id: 'e1', bookId: 'b1', kind: 'note' }
  expect(readStoredDogEar({ ...note, page: 'ix' })).toEqual({ item: note, newer: { page: 'ix' } })
  expect(readStoredDogEar({ ...note, kind: 'song' })).toBeNull()
  expect(readStoredGoals({ currentGoal: 0, goalsByYear: { 2025: 3 } })).toEqual({
    item: { goalsByYear: { 2025: 3 } },
    newer: { currentGoal: 0 },
  })
})

describe('toCopiedBook', () => {
  it('adds what it does not know to what earlier copies held', () => {
    const legacy = JSON.stringify({ theme: 'dark', laeselNewer: { mood: 'glad', place: 'Skagen' } })
    const copied = toCopiedBook({ ...book, legacy, mood: 'trist' })
    expect(copied).toEqual({ ...book, legacy: expect.any(String) as string })
    expect(JSON.parse(copied?.legacy ?? '')).toEqual({
      theme: 'dark',
      laeselNewer: { mood: 'trist', place: 'Skagen' },
    })
  })

  it('gives nothing when there is no room for it, so the caller must keep the whole document', () => {
    expect(toCopiedBook({ ...book, mood: 'x'.repeat(LIMITS.legacy) })).toBeNull()
  })
})
