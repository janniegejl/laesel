import { describe, expect, it } from 'vitest'
import { copyFormatValues as values } from '../../src/data/copyFormatValues'
import { createPlan, splitIntoBatches, toRecords, type Shelf } from '../../src/logic/importPlan'

const emptyShelf: Shelf = { bookIds: new Set(), dogEarIds: new Set(), goals: null, hasGoals: false, unknownParts: null }
const book = (id: string, more = {}) => ({ id, title: `Bog ${id}`, status: 'read', ...more })
const note = (id: string, of: string, more = {}) => ({ id, book: of, kind: 'note', text: `Note ${id}`, ...more })
const copyOf = (parts: object) =>
  JSON.stringify({ [values.mark]: 1, gemt: '2026-12-29', books: [], ears: [], ...parts })
const plan = (parts: object, shelf: Partial<Shelf> = {}) =>
  createPlan(copyOf(parts), values, { ...emptyShelf, ...shelf })
const thrownBy = (work: () => unknown) => {
  try {
    return work()
  } catch (error) {
    return error
  }
}

describe('createPlan', () => {
  it('takes only what is not on the shelf, and counts the rest', () => {
    const ears = [note('e1', 'b1'), note('e2', 'b1'), note('e3', 'b2'), note('e4', 'b9')]
    const { newBooks, newDogEars, skipped, rejected } = plan(
      { books: [book('b1'), book('b2')], ears },
      { bookIds: new Set(['b1', 'b9']), dogEarIds: new Set(['e1']) },
    )
    expect(newBooks.map(({ id }) => id)).toEqual(['b2'])
    // e4 belongs to a book that is only on the shelf.
    expect(newDogEars.map(({ id }) => id)).toEqual(['e2', 'e3', 'e4'])
    expect([skipped, rejected]).toEqual([2, []])
  })

  it('only tells of set-aside fields in records that will be saved', () => {
    const odd = { color: 'grøn' }
    const { setAside } = plan({ books: [book('b1', odd), book('b2', odd)] }, { bookIds: new Set(['b1']) })
    expect(setAside.map(({ id }) => id)).toEqual(['b2'])
  })

  it('takes goals and unknown parts only when the user has none, and tells when they differ', () => {
    const copy = { goal: 12, goals: { 2025: 10 }, theme: 'dark' }
    const goals = { currentGoal: 12, goalsByYear: { 2025: 10 } }
    const unknownParts = '{"theme":"dark"}'
    expect(plan(copy)).toMatchObject({ goals, importsGoals: true, unknownParts, leftOut: [] })
    const nothing = { goals: null, importsGoals: false, unknownParts: null }
    expect(plan(copy, { goals, hasGoals: true, unknownParts })).toMatchObject({ ...nothing, leftOut: [] })
    // A goals document that cannot be read is hers all the same.
    expect(plan(copy, { hasGoals: true, unknownParts: '{}' })).toMatchObject({
      ...nothing,
      leftOut: ['goals', 'unknownParts'],
    })
    expect(plan({ goals: {} }, { hasGoals: true, unknownParts })).toMatchObject({ ...nothing, leftOut: [] })
    expect(plan({ goals: {} })).toMatchObject(nothing)
  })

  it('shows what cannot come along, but stops when unknown data would be lost', () => {
    const long = book('b1', { review: 'x'.repeat(20_001) })
    expect(plan({ books: [long, book('b2')] })).toMatchObject({
      newBooks: [{ id: 'b2' }],
      rejected: [{ id: 'b1', reason: 'too-large', field: 'review' }],
    })
    const other = 'x'.repeat(50_000)
    expect(thrownBy(() => plan({ books: [book('b2')], other }))).toMatchObject({ code: 'copy-too-large' })
    expect(thrownBy(() => createPlan('hello', values, emptyShelf))).toMatchObject({ code: 'not-a-copy' })
  })
})

describe('toRecords', () => {
  it('gives each record its place and what the user knows it by', () => {
    const character = { id: 'e1', book: 'b1', kind: 'person', who: 'Alma', text: '' }
    const { books, dogEars, settings } = toRecords(plan({ books: [book('b1')], ears: [character], goal: 3, x: 1 }))
    expect([...books, ...dogEars, ...settings].map(({ kind, title, path }) => [kind, title, path])).toEqual([
      ['book', 'Bog b1', 'books/b1'],
      ['dogEar', 'Alma', 'dogEars/e1'],
      ['goal', '', 'settings/goals'],
      ['extra', '', 'settings/legacy'],
    ])
  })
})

describe('splitIntoBatches', () => {
  const limits = { count: 3, bytes: 20 }

  it('keeps the order and both limits', () => {
    expect(splitIntoBatches([1, 2, 3, 4, 5, 6, 7], limits)).toEqual([[1, 2, 3], [4, 5, 6], [7]])
    // Each is 10 bytes as JSON: four letters of two bytes and the quotes.
    expect(splitIntoBatches(['øøøø', 'øøøø', 'øøøø'], limits)).toEqual([['øøøø', 'øøøø'], ['øøøø']])
    expect(splitIntoBatches([], limits)).toEqual([])
  })

  it('gives something over the limit a batch of its own', () => {
    const large = 'x'.repeat(30)
    expect(splitIntoBatches(['a', large, 'b'], limits)).toEqual([['a'], [large], ['b']])
  })
})
