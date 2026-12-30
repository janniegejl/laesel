import { describe, expect, it } from 'vitest'
import { afterSaving, chooseYear, leadOf, shelfView, START, type ShelfChoice } from '../../src/logic/shelfView'
import type { StoredBook } from '../../src/logic/types'
import { genreNames } from '../../src/texts/bookForm'

const today = '2026-12-30'
const books: StoredBook[] = [
  { id: 'now', title: 'Bjerget', author: 'Otto Falk', status: 'reading', started: '2026-12-01' },
  { id: 'wish', title: 'Tågen', status: 'want', genre: 'novel' },
  { id: 'a26', title: 'Haven', author: 'Ida Lund', status: 'read', finished: '2026-03-01' },
  { id: 'b26', title: 'Alene', author: 'Lea Skov', status: 'read', finished: '2026-02-01', rating: 5 },
  { id: 'c25', title: 'Fyret', author: 'Otto Falk', status: 'read', finished: '2025-05-01' },
  { id: 'd24', title: 'Søen', author: 'Otto Falk', status: 'read', finished: '2024' },
]
const show = (choice: Partial<ShelfChoice> = {}, order: 'date' | 'title' = 'date') =>
  shelfView(books, { ...START, ...choice }, { order, today, genreNames })
const ids = (list: readonly { id: string }[]) => list.map(({ id }) => id)

describe('the shelf', () => {
  it('starts with the newest year, and with what is being read and wished for', () => {
    const view = show()
    expect(view).toMatchObject({ year: 2026, years: [2026, 2025, 2024], isSearching: false, isEmpty: false })
    expect(ids(view.reading)).toEqual(['now'])
    expect(ids(view.read)).toEqual(['a26', 'b26'])
    expect(ids(view.want)).toEqual(['wish'])
    expect(view.counts).toEqual({ all: 4, reading: 1, read: 2, want: 1 })
    expect(ids(show({}, 'title').read)).toEqual(['b26', 'a26'])
  })

  it('searches in all years, and the counts cover them whatever is typed', () => {
    const view = show({ year: 2025, query: ' falk ' })
    expect(view.isSearching).toBe(true)
    expect(ids(view.reading)).toEqual(['now'])
    expect(ids(view.read)).toEqual(['c25', 'd24'])
    expect(view.counts).toEqual({ all: 6, reading: 1, read: 4, want: 1 })
    // The spines at the top follow the year and never the search.
    expect(ids(view.spines)).toEqual(['c25'])
  })

  it('searches only among the books of the filter, whose counts stay', () => {
    const view = show({ status: 'read', query: 'falk' })
    expect(ids([...view.reading, ...view.want])).toEqual([])
    expect(ids(view.read)).toEqual(['c25', 'd24'])
    expect(view.counts.all).toBe(6)
    expect(show({ query: 'findes ikke' }).isEmpty).toBe(true)
  })

  it('counts a book that is read again once among all of them', () => {
    const again: StoredBook = { id: 'x', title: 'X', status: 'reading', previousReads: [{ finished: '2026-01-01' }] }
    const { counts } = shelfView([again], START, { order: 'date', today, genreNames })
    expect(counts).toEqual({ all: 1, reading: 1, read: 1, want: 0 })
  })
})

describe('the choice of year', () => {
  it('clears filter and search', () => {
    expect(chooseYear(books, 2025)).toEqual({ year: 2025, status: 'all', query: '' })
    expect(chooseYear(books, 'all')).toEqual({ year: 'all', status: 'all', query: '' })
  })

  it('follows into a new year when the newest was chosen', () => {
    const choice = chooseYear(books, 2026)
    const later: StoredBook[] = [...books, { id: 'e27', title: 'Ny', status: 'read', finished: '2027-01-01' }]
    expect(shelfView(later, choice, { order: 'date', today, genreNames }).year).toBe(2027)
  })

  it('shows a book that was just saved as read in a later year', () => {
    const choice = { ...START, year: 2024 }
    expect(afterSaving(choice, { status: 'read', finished: '2025-05-01' }).year).toBeNull()
    expect(afterSaving(choice, { status: 'read', finished: '2024' })).toBe(choice)
    expect(afterSaving(choice, { status: 'reading', finished: '2025-05-01' })).toBe(choice)
    const all = { ...START, year: 'all' as const }
    expect(afterSaving(all, { status: 'read', finished: '2025-05-01' })).toBe(all)
  })
})

describe('the line under the name', () => {
  it('counts the books of the calendar year, or says which year she looks at', () => {
    expect(leadOf(books, 2026, today)).toEqual({ kind: 'this-year', count: 2 })
    expect(leadOf(books, 'all', today)).toEqual({ kind: 'this-year', count: 2 })
    expect(leadOf(books, 2024, today)).toEqual({ kind: 'year', year: 2024 })
    expect(leadOf(books, 2026, '2027-01-01')).toEqual({ kind: 'start' })
    expect(leadOf([], 2026, today)).toEqual({ kind: 'start' })
  })
})
