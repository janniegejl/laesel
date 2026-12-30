import { expect, it } from 'vitest'
import { booksMatching, filterFrom, otherValues, type ShelfFilter } from '../../src/logic/shelfFilter'
import type { Book } from '../../src/logic/types'

const names = { novel: 'Roman' } as unknown as Parameters<typeof booksMatching>[2]
const book = (id: string, changes: Partial<Book> = {}): Book => ({
  id,
  title: id,
  status: 'read',
  finished: '2026-03-10',
  ...changes,
})
const books = [
  book('a', { author: 'Lea Skov', country: 'Danmark/Norge', genre: 'novel', authorGender: 'woman', isBookClub: true }),
  book('b', { author: 'lea skov', country: 'Norge', finished: '2025-04-01' }),
  book('c', { author: 'Otto Falk', country: 'Norge', status: 'reading', finished: '', genre: 'novel' }),
]
const found = (filter: ShelfFilter) => booksMatching(books, filter, names).map(({ id }) => id)

it('finds an author and the book club across years, however the name is written', () => {
  expect(found({ by: 'author', value: 'Lea Skov', year: 'all' })).toEqual(['a', 'b'])
  expect(found({ by: 'club', value: '', year: 'all' })).toEqual(['a'])
})

it('counts a book under each of its countries, also one that is being read', () => {
  expect(found({ by: 'country', value: 'Norge', year: 2026 })).toEqual(['a', 'c'])
  expect(found({ by: 'country', value: 'Danmark', year: 'all' })).toEqual(['a'])
})

it('counts only read books under a month, a gender and a genre', () => {
  expect(found({ by: 'genre', value: 'Roman', year: 'all' })).toEqual(['a'])
  expect(found({ by: 'gender', value: 'woman', year: 2026 })).toEqual(['a'])
  expect(found({ by: 'month', value: '3', year: 2026 })).toEqual(['a'])
  expect(found({ by: 'month', value: '4', year: 2026 })).toEqual([])
})

it('offers the other values of the same kind, but not for an author', () => {
  expect(otherValues(books, { by: 'country', value: 'Norge', year: 'all' }, names)).toEqual(['Norge', 'Danmark'])
  expect(otherValues(books, { by: 'author', value: 'Lea Skov', year: 'all' }, names)).toEqual([])
})

it('reads the filter from the address, and nothing that is not one', () => {
  expect(filterFrom({ by: 'month', value: '3', year: '2026' })).toEqual({ by: 'month', value: '3', year: 2026 })
  expect(filterFrom({ by: 'club' })).toEqual({ by: 'club', value: '', year: 'all' })
  expect(filterFrom({ by: 'colour', value: 'x' })).toBeNull()
  expect(filterFrom({ by: 'author' })).toBeNull()
})
