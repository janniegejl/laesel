import { inspect } from 'node:util'
import { describe, expect, it } from 'vitest'
import { copyFormatValues as values } from '../../src/data/copyFormatValues'
import { toBackup } from '../../src/logic/backup'
import { createPlan, hasSameContent, splitIntoBatches, toRecords, type Shelf } from '../../src/logic/importPlan'
import { bookSchema } from '../../src/logic/schemas'

const emptyShelf: Shelf = { books: new Map(), dogEars: new Map(), goals: null, hasGoals: false, unknownParts: null }
const book = (id: string, more = {}) => ({ id, title: `Bog ${id}`, status: 'read', ...more })
const note = (id: string, of: string, more = {}) => ({ id, book: of, kind: 'note', text: `Note ${id}`, ...more })
const copyOf = (parts: object) =>
  JSON.stringify({ [values.mark]: 1, gemt: '2026-12-29', books: [], ears: [], ...parts })
const plan = (parts: object, shelf: Partial<Shelf> = {}) =>
  createPlan(copyOf(parts), values, { ...emptyShelf, ...shelf })
/** What stands in them does not matter. */
const onShelf = (...ids: string[]) => new Map(ids.map((id) => [id, {}]))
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
      { books: onShelf('b1', 'b9'), dogEars: onShelf('e1') },
    )
    expect(newBooks.map(({ id }) => id)).toEqual(['b2'])
    // e4 belongs to a book that is only on the shelf.
    expect(newDogEars.map(({ id }) => id)).toEqual(['e2', 'e3', 'e4'])
    expect([skipped, rejected]).toEqual([2, []])
  })

  it('only tells of set-aside fields in records that will be saved', () => {
    const odd = { color: 'grøn' }
    const { setAside } = plan({ books: [book('b1', odd), book('b2', odd)] }, { books: onShelf('b1') })
    expect(setAside.map(({ id }) => id)).toEqual(['b2'])
  })

  it('knows a record again that a newer version has written, also in a copy made by this one', () => {
    const newBook = { ...book('b1'), mood: 'glad', motif: 'volcano' }
    const newDogEar = { id: 'e1', bookId: 'b1', kind: 'note', text: 'Husk.', colour: 'red' }
    const documents = [
      { collection: 'books', id: 'b1', data: newBook },
      { collection: 'dogEars', id: 'e1', data: newDogEar },
    ]
    const { html } = toBackup(documents, '2026-12-30', values)
    const planWith = (mood: string) => {
      const books = new Map([['b1', { ...newBook, mood }]])
      return createPlan(html, values, { ...emptyShelf, books, dogEars: new Map([['e1', newDogEar]]) })
    }
    expect(planWith('glad')).toMatchObject({ skipped: 2, differing: [] })
    expect(planWith('trist')).toMatchObject({ skipped: 2, differing: [{ id: 'b1' }] })
  })

  it('names what is on the shelf already but differs in the file, whatever the order of the fields', () => {
    const parts = {
      books: ['b1', 'b2', 'b3', 'b4'].map((id) =>
        book(id, { review: 'God.', foer: [{ s: '2019', f: '2020' }], x: 1, y: 2 }),
      ),
      ears: [note('e1', 'b1'), note('e2', 'b1')],
    }
    const { newBooks, newDogEars } = plan(parts)
    const turned = (data: object) => Object.fromEntries(Object.entries(data).toReversed())
    const books = new Map<string, unknown>(newBooks.map((data) => [data.id, turned(data)]))
    books.set('b1', { ...turned(newBooks[0] ?? {}), legacy: '{"y":2,"x":1}' })
    const dogEars = new Map<string, unknown>(newDogEars.map((data) => [data.id, turned(data)]))
    expect(plan(parts, { books, dogEars })).toMatchObject({ skipped: 6, differing: [] })

    books.set('b2', { ...newBooks[1], review: 'Rettet i Læsel.' })
    books.set('b3', { ...newBooks[2], rating: 4 })
    // The app cannot read this one.
    books.set('b4', { id: 'b4' })
    dogEars.set('e2', { ...newDogEars[1], text: 'Rettet.' })
    expect(plan(parts, { books, dogEars })).toMatchObject({
      newBooks: [],
      skipped: 6,
      differing: [
        { kind: 'book', id: 'b2', title: 'Bog b2' },
        { kind: 'book', id: 'b3', title: 'Bog b3' },
        { kind: 'book', id: 'b4', title: 'Bog b4' },
        { kind: 'dogEar', id: 'e2', title: 'Note e2' },
      ],
    })
  })

  it('finds no difference in a copy that was just made, whatever she has changed since the import', () => {
    const { newBooks, newDogEars } = plan({
      books: [book('b1', { finished: '', color: 'grøn', foer: [{ s: 'x', f: '2019' }], mood: 1 })],
      ears: [note('e1', 'b1', { page: 'x', mood: 1 })],
    })
    const stored = [
      // Kept as something that could not be used, and now she has written it herself.
      { ...newBooks[0], id: 'b1', finished: '2026-01-02', color: '#aabbcc', previousReads: [{ finished: '2018' }] },
      // Made in the app.
      { id: 'b2', title: 'Ny', status: 'want', isFavorite: false, companionIds: [], previousReads: [], genre: '' },
      { id: 'b3', title: 'Ny', status: 'read', review: '', author: '', rating: 0, authorGender: '', finished: '2024' },
    ]
    expect(stored.every((data) => bookSchema.safeParse(data).success)).toBe(true)
    const ears = [{ ...newDogEars[0], id: 'e1', page: 7 }]
    const shelf = {
      books: new Map(stored.map((data) => [data.id, data])),
      dogEars: new Map(ears.map((data) => [data.id, data])),
    }
    const documents = [
      ...stored.map((data) => ({ collection: 'books', id: data.id, data })),
      ...ears.map((data) => ({ collection: 'dogEars', id: data.id, data })),
    ]
    const { html } = toBackup(documents, '2026-12-30', values)
    const again = createPlan(html, values, { ...emptyShelf, ...shelf })
    expect(again.skipped).toBe(stored.length + 1)
    expect(again.differing).toEqual([])
  })

  it('keeps half an emoji from the server, which would refuse it or change it without a word', () => {
    const half = '\ud83d'
    const { newBooks, newDogEars } = plan({
      books: [book('b1', { review: `Hej ${half} slut`, fellows: '📚' })],
      ears: [note('e1', 'b1', { text: half })],
    })
    expect(newBooks).toMatchObject([{ review: 'Hej \ufffd slut', companionNotes: '📚' }])
    expect(newDogEars).toMatchObject([{ text: '\ufffd' }])
  })

  it('never has text from the file in what it throws', () => {
    const files = [
      copyOf({ x: 1 }).replace('"x":1', '"x":HEMMELIG'),
      copyOf({ x: 'HEMMELIG' }).replace('"HEMMELIG"', '"han sagde "HEMMELIG""'),
      '{"a":"HEMMELIG',
      'HEMMELIG',
    ]
    for (const file of files) {
      const error = thrownBy(() => createPlan(file, values, emptyShelf))
      expect(error).toMatchObject({ code: 'not-a-copy' })
      expect(inspect(error, { depth: null })).not.toContain('HEMMELIG')
    }
  })

  it('takes goals and unknown parts only when the user has none, and tells when they differ', () => {
    const copy = { goal: 12, goals: { 2025: 10 }, theme: 'dark' }
    const goals = { currentGoal: 12, goalsByYear: { 2025: 10 } }
    const unknownParts = '{"theme":"dark"}'
    expect(plan(copy)).toMatchObject({ goals, importsGoals: true, unknownParts, leftOut: [] })
    const nothing = { goals: null, importsGoals: false, unknownParts: null }
    expect(plan(copy, { goals, hasGoals: true, unknownParts })).toMatchObject({ ...nothing, leftOut: [] })
    const two = plan(
      { ...copy, language: 'da' },
      { goals, hasGoals: true, unknownParts: '{"language":"da","theme":"dark"}' },
    )
    expect(two).toMatchObject({ ...nothing, leftOut: [] })
    // A goals document that cannot be read is hers all the same.
    expect(plan(copy, { hasGoals: true, unknownParts: '{}' })).toMatchObject({
      ...nothing,
      leftOut: ['goals', 'unknownParts'],
    })
    expect(plan({ goals: {} }, { hasGoals: true, unknownParts })).toMatchObject({ ...nothing, leftOut: [] })
    expect(plan({ goals: {} })).toMatchObject(nothing)
  })

  it('fills in the goals of the years she has none for, and leaves her own as they are', () => {
    const goals = { goalsByYear: { 2026: 30 } }
    const made = plan({ goal: 12, goals: { 2025: 10, 2026: 24 } }, { goals, hasGoals: true })
    expect(made.goals).toEqual({ currentGoal: 12, goalsByYear: { 2025: 10 } })
    expect(made).toMatchObject({ importsGoals: true, leftOut: ['goals'] })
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

describe('hasSameContent', () => {
  it('sees every difference, also a field that only one of them has', () => {
    expect(hasSameContent({ a: [{ b: 1 }] }, { a: [{ b: 1 }] })).toBe(true)
    for (const other of [
      {},
      { a: [] },
      { a: [{ b: 2 }] },
      { a: [{ b: 1 }, 2] },
      { a: [{ b: 1 }], c: 1 },
      null,
      undefined,
    ]) {
      expect(hasSameContent({ a: [{ b: 1 }] }, other)).toBe(false)
    }
  })
})

describe('a field that the old app itself called legacy', () => {
  it('is compared like any other', () => {
    expect(hasSameContent({ legacy: 'a' }, { legacy: 'b' })).toBe(false)
    expect(hasSameContent({ legacy: '{"legacy":"a","x":1}' }, { legacy: '{"x":1,"legacy":"b"}' })).toBe(false)
    expect(hasSameContent({ legacy: '{"legacy":"a","x":1}' }, { legacy: '{"x":1,"legacy":"a"}' })).toBe(true)
    const [one, other] = ['a', 'b'].map((legacy) => ({ books: [book('b1', { legacy })], legacy }))
    const { newBooks, unknownParts } = plan(one ?? {})
    const shelf = { books: new Map([['b1', newBooks[0]]]), unknownParts }
    expect(plan(other ?? {}, shelf)).toMatchObject({ differing: [{ id: 'b1' }], leftOut: ['unknownParts'] })
    expect(plan(one ?? {}, shelf)).toMatchObject({ differing: [], leftOut: [] })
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
