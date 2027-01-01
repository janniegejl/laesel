import { describe, expect, it } from 'vitest'
import { filterBooks } from '../../src/logic/search'
import { progressPercent, sortBooks } from '../../src/logic/shelf'
import type { Book } from '../../src/logic/types'

const book = (title: string, fields: Partial<Book> = {}): Book => ({ id: 'b', title, status: 'read', ...fields })
const titles = (books: Book[]) => books.map(({ title }) => title)

// Not in date order, so no tie is settled by the input.
const shelf = [
  book('Abe', { author: 'Bo Ørsted', status: 'reading', started: '2022-01-01', country: 'Norge' }),
  book('Åen', { author: 'Otto Zahl', finished: '2023-01-01', isFavorite: true, genre: 'other', customGenre: 'Krimi' }),
  book('Zebra', { finished: '2025-01-01', genre: 'novel' }),
  book('Ørn', { author: 'Ida Åberg', finished: '2024-01-01', rating: 5 }),
]

const genreNames = {
  novel: 'Roman',
  shortStoryCollection: 'Novellesamling',
  shortStory: 'Novelle',
  graphicNovel: 'Grafisk roman',
  nonfiction: 'Faglitteratur',
  essays: 'Essays',
  memoir: 'Erindringer',
  drama: 'Drama',
  childrensBook: 'Børnebog',
  '': '',
}

describe('shelf order', () => {
  it('shows what is being read first and then the latest read', () => {
    expect(titles(sortBooks(shelf, 'date'))).toEqual(['Abe', 'Zebra', 'Ørn', 'Åen'])
  })

  it('sorts Danish letters last, authors by last name and books without author at the end', () => {
    expect(titles(sortBooks(shelf, 'title'))).toEqual(['Abe', 'Zebra', 'Ørn', 'Åen'])
    expect(titles(sortBooks(shelf, 'author'))).toEqual(['Åen', 'Abe', 'Ørn', 'Zebra'])
  })

  it('puts hearts first, then stars, then the latest read', () => {
    expect(titles(sortBooks(shelf, 'favorite'))).toEqual(['Åen', 'Ørn', 'Zebra', 'Abe'])
    expect(titles(shelf)).toEqual(['Abe', 'Åen', 'Zebra', 'Ørn'])
  })

  it.each(['title', 'author', 'favorite'] as const)('keeps the latest read first among equals by %s', (order) => {
    const twins = [book('Fyret', { finished: '2023' }), book('Fyret', { finished: '2025' })]
    expect(sortBooks(twins, order).map(({ finished }) => finished)).toEqual(['2025', '2023'])
  })

  it('sorts the same last name by the whole name, and the same author by title', () => {
    const books = [
      book('Bjerget', { author: 'Otto Falk', finished: '2025' }),
      book('Åen', { author: 'Ida Falk', finished: '2027' }),
      book('Zebra', { author: 'Ida Falk', finished: '2026' }),
    ]
    expect(titles(sortBooks(books, 'author'))).toEqual(['Zebra', 'Åen', 'Bjerget'])
  })

  it('sorts what is being read by when it was started, and the same day by title', () => {
    const reading = (title: string, started: string) => book(title, { status: 'reading', started })
    const books = [reading('Åen', '2025-01-01'), reading('Zebra', '2025-01-01'), reading('Abe', '2024'), book('Bi')]
    expect(titles(sortBooks([...books, reading('Ørn', '2026')], 'date'))).toEqual(['Ørn', 'Zebra', 'Åen', 'Abe', 'Bi'])
  })

  it('gives no progress without a page count and never more than 100 percent', () => {
    expect(progressPercent(book('x', { pages: 0, currentPage: 10 }))).toBeNull()
    expect(progressPercent(book('x'))).toBeNull()
    expect(progressPercent(book('x', { pages: 300 }))).toBe(0)
    expect(progressPercent(book('x', { pages: 300, currentPage: 100 }))).toBe(33)
    expect(progressPercent(book('x', { pages: 300, currentPage: 900 }))).toBe(100)
    // The app she listens in knows how far she is.
    expect(progressPercent(book('x', { pages: 300, currentPage: 100, isAudiobook: true }))).toBeNull()
  })
})

describe('search', () => {
  const find = (query: string, status: Book['status'] | 'all' = 'all') =>
    titles(filterBooks(shelf, { status, query, genreNames }))

  it('folds accents as the old app does, so å is found by a but ø not by o', () => {
    expect(find(' AEN ')).toEqual(['Åen'])
    expect(find('orn')).toEqual([])
    expect(find('ørn')).toEqual(['Ørn'])
  })

  it('searches author, country and the Danish genre, within the chosen status', () => {
    expect(find('zahl')).toEqual(['Åen'])
    expect(find('norge')).toEqual(['Abe'])
    expect(find('roman')).toEqual(['Zebra'])
    expect(find('krimi')).toEqual(['Åen'])
    expect(find('novel')).toEqual([])
    expect(find('', 'reading')).toEqual(['Abe'])
  })
})
