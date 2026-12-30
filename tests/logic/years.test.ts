import { describe, expect, expectTypeOf, it, vi } from 'vitest'
import { formatDate, toDateText, validateDates, yearOf } from '../../src/logic/dates'
import type { Book, StoredBook } from '../../src/logic/types'
import { availableYears, booksInYear, oncePerBook, type Reading, shownYear } from '../../src/logic/years'

const book = (id: string, fields: Partial<Book> = {}): Book => ({ id, title: id, status: 'read', ...fields })
const ids = (books: Book[]) => books.map(({ id }) => id)

describe('years', () => {
  const shelf = [
    book('yearOnly', { finished: '2025' }),
    book('old', { finished: '2023-05-01' }),
    book('undated'),
    book('wish', { status: 'want' }),
  ]

  it('files a book under the year it was finished, and an undated one under the newest', () => {
    expect(availableYears(shelf)).toEqual([2025, 2023])
    expect(ids(booksInYear(shelf, 2025))).toEqual(['yearOnly', 'undated', 'wish'])
    expect(ids(booksInYear(shelf, 2023))).toEqual(['old'])
    expect(ids(booksInYear(shelf, 'all'))).toEqual(ids(shelf))
  })

  it('shows the last year with books on 1 January, not an empty one', () => {
    expect(shownYear(shelf, null, '2026-01-01')).toBe(2025)
    expect(shownYear(shelf, 2023, '2026-01-01')).toBe(2023)
    expect(shownYear(shelf, 'all', '2026-01-01')).toBe('all')
    expect(shownYear([book('wish', { status: 'want' })], null, '2026-01-01')).toBe(2026)
    expect(ids(booksInYear([book('wish', { status: 'want' })], 2026))).toEqual(['wish'])
    expect(ids(booksInYear([book('undated')], 2026))).toEqual(['undated'])
  })

  it('shows a book in every year it was read, with that reading’s date', () => {
    const again = book('again', {
      status: 'reading',
      started: '2026-02-01',
      previousReads: [{ finished: '2022-03-01' }, { finished: '2024' }],
    })
    expect(availableYears([again])).toEqual([2024, 2022])
    expect(booksInYear([again], 2022)).toMatchObject([{ status: 'read', finished: '2022-03-01', rereadNumber: 0 }])
    expect(booksInYear([again], 2024)).toMatchObject([
      { status: 'read', finished: '2024', rereadNumber: 1 },
      { status: 'reading', started: '2026-02-01', rereadNumber: 2 },
    ])
    expect(oncePerBook(booksInYear([again], 2024))).toMatchObject([{ status: 'reading' }])
  })

  it('counts the readings of a finished book in order, including one from before Læsel', () => {
    const reread = book('reread', {
      finished: '2025-08-01',
      readBefore: true,
      previousReads: [{ finished: '2025-02-01' }, { finished: '2023' }],
    })
    expect(booksInYear([reread], 2025)).toMatchObject([{ finished: '2025-08-01', rereadNumber: 3 }])
    expect(booksInYear([reread], 2023)).toMatchObject([{ finished: '2023', rereadNumber: 1 }])
  })

  // Checked by the type check, not when the tests run.
  it('does not let a display copy be saved as a book', () => {
    expectTypeOf<Book>().toExtend<StoredBook>()
    expectTypeOf<Reading>().not.toExtend<StoredBook>()
    expectTypeOf<Reading>().not.toExtend<Partial<StoredBook>>()
    expectTypeOf<Partial<Reading>>().not.toExtend<Partial<StoredBook>>()
  })
})

describe('dates', () => {
  it('knows that it is a new day half an hour after midnight, when it is still yesterday in Greenwich', () => {
    vi.stubEnv('TZ', 'Europe/Copenhagen')
    expect(toDateText(new Date('2026-07-31T22:30:00Z'))).toBe('2026-08-01')
    vi.unstubAllEnvs()
  })

  it('writes dates in Danish and never shows nonsense', () => {
    expect(['2025-01-03', '2025-05-17', '2025-10-31', '2025', ''].map(formatDate)).toEqual([
      '3. jan 2025',
      '17. maj 2025',
      '31. okt 2025',
      '2025',
      '',
    ])
    expect(formatDate('2025-13-45')).toBe('2025')
    expect(['', '0000', '2025-02-01'].map(yearOf)).toEqual([null, null, 2025])
  })

  it.each([
    ['', '2025-01-01', 'read', {}],
    ['2025-02-01', '2025-01-31', 'read', { finished: 'finished-before-started' }],
    ['2025-02-01', '2025', 'read', {}],
    ['2025-02-01', '2024', 'read', { finished: 'finished-before-started' }],
    ['2025', '2025-01-01', 'read', {}],
    ['2025', '2024-12-31', 'read', { finished: 'finished-before-started' }],
    ['2025', '2024', 'read', { finished: 'finished-before-started' }],
    ['', '25', 'read', { finished: 'invalid-year' }],
    ['', '2027', 'read', { finished: 'invalid-year' }],
    ['', '0025-01-01', 'read', { finished: 'invalid-year' }],
    ['0999-12-31', '1000-01-01', 'read', { started: 'invalid-year' }],
    ['0025-01-01', '0025-01-01', 'want', {}],
    // Nothing is assumed about a date that is missing, also when the book has been read.
    ['2026-07-01', '', 'read', {}],
    ['2026-07-01', '', 'reading', {}],
    ['2026-07-01', '2020', 'want', {}],
  ] as const)('judges started "%s", finished "%s" for %s as %o', (started, finished, status, expected) => {
    expect(validateDates({ started, finished, status, today: '2026-06-01' })).toEqual(expected)
  })
})
