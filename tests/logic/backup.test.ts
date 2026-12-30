import { describe, expect, it, vi } from 'vitest'
import { copyFormatValues as values } from '../../src/data/copyFormatValues'
import { toBackup } from '../../src/logic/backup'
import { readCopy, writeCopy } from '../../src/logic/legacyCopy'
import { LIMITS } from '../../src/logic/limits'

vi.mock('../../src/logic/legacyCopy', { spy: true })

const TODAY = '2026-12-30'
const book = { id: 'b1', title: 'Fyret', status: 'read' }
const stored = (collection: string, id: string, data: object) => ({ collection, id, data })
const readable = [
  stored('books', 'b1', book),
  stored('dogEars', 'e1', { id: 'e1', bookId: 'b1', kind: 'note', text: 'Husk lyset.' }),
  stored('settings', 'goals', { currentGoal: 12 }),
  stored('settings', 'legacy', { legacy: '{"theme":"dark"}' }),
]
const read = (html: string) => readCopy(html, values)
const extraOf = (html: string) => JSON.parse(read(html).library.extra ?? 'null') as Record<string, unknown>
const thrownBy = (work: () => unknown) => {
  try {
    return work()
  } catch (error) {
    return error
  }
}

describe('toBackup', () => {
  it('writes everything that can be read', () => {
    const { html, unreadable } = toBackup(readable, TODAY, values)
    expect(unreadable).toBe(0)
    expect(read(html)).toStrictEqual({
      library: {
        books: [book],
        dogEars: [readable[1]?.data],
        goals: { currentGoal: 12 },
        extra: '{"theme":"dark"}',
      },
      savedOn: TODAY,
      rejected: [],
      setAside: [],
    })
  })

  it('keeps every document the app cannot show, whatever is wrong with it or where it lies', () => {
    const broken = [
      stored('books', 'b2', { id: 'b2', title: 'Uden status' }),
      stored('books', 'b3', { ...book, id: 'another' }),
      stored('dogEars', 'e2', { id: 'e2', kind: 'song' }),
      stored('settings', 'goals', { currentGoal: 'many' }),
      stored('settings', 'legacy', { legacy: 7 }),
      stored('settings', 'colours', { a: 1 }),
      // A collection that is made later, before anyone thinks of the copy.
      stored('photos', 'p1', { caption: 'Havnen' }),
    ]
    const { html, unreadable } = toBackup([stored('books', 'b1', book), ...broken], TODAY, values)
    expect(unreadable).toBe(broken.length)
    expect(read(html).library.books).toEqual([book])
    expect(extraOf(html)).toEqual({ laeselUnreadable: broken })
  })

  it('keeps what it does not know with its own book, and tells of a field that will not show', () => {
    const newer = { ...book, motif: 'volcano', mood: 'glad' }
    const goals = { currentGoal: 12, perMonth: 2 }
    const { html, unreadable } = toBackup(
      [stored('books', 'b1', newer), stored('settings', 'goals', goals)],
      TODAY,
      values,
    )
    expect(unreadable).toBe(0)
    const { library, setAside } = read(html)
    const legacy = '{"laeselNewer":{"motif":"volcano","mood":"glad"}}'
    expect(library).toMatchObject({ books: [{ ...book, legacy }], goals: { currentGoal: 12 } })
    expect(setAside).toEqual([{ id: 'b1', title: 'Fyret', field: 'motif' }])
    expect(extraOf(html)).toEqual({ laeselUnreadable: [stored('settings', 'goals', goals)] })
    // It is told until she has chosen another, and is kept all the same.
    const chosen = toBackup([stored('books', 'b1', { ...book, motif: 'sun', legacy })], TODAY, values)
    expect(read(chosen.html)).toMatchObject({ library: { books: [{ motif: 'sun', legacy }] }, setAside: [] })
  })

  it('keeps the whole document when there is no room with the book', () => {
    const large = { ...book, legacy: JSON.stringify({ theme: 'x'.repeat(LIMITS.legacy - 100) }), mood: 'y'.repeat(200) }
    // It does not fit outside either, and then there is no copy rather than one without it.
    expect(thrownBy(() => toBackup([stored('books', 'b1', large)], TODAY, values))).toMatchObject({
      code: 'too-much-unreadable',
    })
    const longTitle = { ...book, title: 'x'.repeat(LIMITS.title + 1) }
    expect(extraOf(toBackup([stored('books', 'b1', longTitle)], TODAY, values).html)).toEqual({
      laeselUnreadable: [stored('books', 'b1', longTitle)],
    })
  })

  it('joins them with those from an earlier copy, each only once', () => {
    const [first, second] = ['b2', 'b3'].map((id) => stored('books', id, { id }))
    const legacy = JSON.stringify({ theme: 'dark', laeselUnreadable: [first] })
    const { html } = toBackup(
      [stored('settings', 'legacy', { legacy }), first, second].flatMap((found) => found ?? []),
      TODAY,
      values,
    )
    expect(extraOf(html)).toEqual({ theme: 'dark', laeselUnreadable: [first, second] })
  })

  it('keeps those from an earlier copy that are not in the database any more', () => {
    const [gone, here] = ['b2', 'b3'].map((id) => stored('books', id, { id }))
    const legacy = stored('settings', 'legacy', { legacy: JSON.stringify({ laeselUnreadable: [gone] }) })
    expect(extraOf(toBackup([legacy, ...(here ? [here] : [])], TODAY, values).html)).toEqual({
      laeselUnreadable: [gone, here],
    })
  })

  it.each(['books', 'dogEars'] as const)('does not hand over a copy where some of the %s are missing', (list) => {
    const html = toBackup(readable, TODAY, values).html
    const without = toBackup(
      readable.filter(({ collection }) => collection !== list),
      TODAY,
      values,
    ).html
    vi.mocked(writeCopy).mockReturnValueOnce({ json: '', html: without })
    expect(thrownBy(() => toBackup(readable, TODAY, values))).toMatchObject({ code: 'copy-failed' })
    expect(toBackup(readable, TODAY, values).html).toBe(html)
  })

  it('refuses, with the number, when they take up more than a copy can bring back', () => {
    const large = stored('books', 'b2', { id: 'b2', review: 'x'.repeat(LIMITS.legacy) })
    expect(thrownBy(() => toBackup([...readable, large], TODAY, values))).toMatchObject({
      code: 'too-much-unreadable',
      count: 1,
    })
  })

  it('takes dog-ears along that have lost their book', () => {
    const lost = stored('dogEars', 'e9', { id: 'e9', bookId: 'gone', kind: 'note', text: 'Alene.' })
    const { html, unreadable } = toBackup([...readable, lost], TODAY, values)
    expect(unreadable).toBe(0)
    expect(html).toContain('Alene.')
    expect(read(html).rejected).toMatchObject([{ id: 'e9', reason: 'missing-book' }])
  })
})
