import { describe, expect, it } from 'vitest'
import { countryBars, goalOf, statsOf, statYears } from '../../src/logic/stats'
import type { Book } from '../../src/logic/types'

const names = { novel: 'Roman' } as unknown as Parameters<typeof statsOf>[2]
const read = (id: string, changes: Partial<Book> = {}): Book => ({
  id,
  title: id,
  status: 'read',
  finished: '2026-03-10',
  ...changes,
})

const books: Book[] = [
  read('a', { pages: 100, rating: 5, authorGender: 'woman', genre: 'novel', country: 'Danmark/Norge' }),
  read('b', { pages: 50, rating: 2, authorGender: 'man', genre: 'other', customGenre: 'Krimi', finished: '2026' }),
  read('c', { finished: '2025-12-01', previousReads: [{ finished: '2024-01-05' }] }),
  { id: 'd', title: 'd', status: 'reading', pages: 999 },
]

describe('the figures of a year', () => {
  const stats = statsOf(books, 2026, names)

  it('counts the read books, their pages and stars, and what is being read', () => {
    expect([stats.read, stats.pages, stats.rating, stats.reading, stats.allRead]).toEqual([2, 150, 3.5, 1, 3])
  })

  it('puts them on their months, and tells how many have none', () => {
    expect(stats.periods.map(({ count }) => count)).toEqual([0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0])
    expect(stats.withoutMonth).toBe(1)
  })

  it('counts genders, genres and each country of a book', () => {
    expect(stats.genders.map(({ name, count }) => [name, count])).toEqual([
      ['man', 1],
      ['woman', 1],
    ])
    expect(stats.genres.map(({ name }) => name)).toEqual(['Krimi', 'Roman'])
    expect(stats.countries.map(({ name, count }) => [name, count])).toEqual([
      ['Danmark', 1],
      ['Norge', 1],
    ])
    expect(stats.top.map(({ id }) => id)).toEqual(['a', 'b'])
  })

  it('counts a book that is read again in each year, and by years under all', () => {
    expect(statsOf(books, 2024, names).read).toBe(1)
    expect(statsOf(books, 'all', names).periods.map(({ name, count }) => [name, count])).toEqual([
      ['2024', 1],
      ['2025', 1],
      ['2026', 2],
    ])
  })
})

it('offers this year also before anything is read in it', () => {
  expect(statYears(books, '2027-01-02')).toEqual([2027, 2026, 2025, 2024])
})

describe('the countries that get a column', () => {
  const countries = (...counts: number[]) => counts.map((count, at) => ({ name: `land ${at}`, count }))

  it('are all of them up to seven', () => {
    expect(countryBars(countries(3, 1, 1, 1, 1, 1, 1)).bars).toHaveLength(7)
  })

  it('are at most six, and countries with as many books are not parted', () => {
    const { bars, rest } = countryBars(countries(5, 4, 3, 3, 3, 1, 1, 1))
    expect([bars.length, rest.length]).toEqual([5, 3])
    expect(countryBars(countries(2, 2, 2, 2, 2, 2, 2, 2)).bars).toHaveLength(6)
  })
})

it('has 24 as the goal until she has set one, and the old one for years without their own', () => {
  expect(goalOf(null, 2026)).toBe(24)
  expect(goalOf({ currentGoal: 30, goalsByYear: { '2025': 12 } }, 2026)).toBe(30)
  expect(goalOf({ currentGoal: 30, goalsByYear: { '2025': 12 } }, 2025)).toBe(12)
})
