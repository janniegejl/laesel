import { expect, it } from 'vitest'
import { bookWithTitle, detailsOf, spelledOnShelf, suggestionsFor } from '../../src/logic/suggestions'
import type { Book } from '../../src/logic/types'

const book = (id: string, changes: Partial<Book>): Book => ({ id, title: id, status: 'read', ...changes })
const books = [
  book('Haven', { author: 'Ida Lünd', country: 'Danmark', authorGender: 'woman' }),
  book('Fyret', { author: 'Ida Lünd' }),
  book('Bjerget', { author: 'Otto Falk', country: 'Norge/Danmark' }),
]

it('suggests from the start of any word, whatever the accents, with how many books there are', () => {
  expect(suggestionsFor(books, 'author', 'lun')).toEqual([{ value: 'Ida Lünd', count: 2 }])
  expect(suggestionsFor(books, 'author', 'da')).toEqual([])
  expect(suggestionsFor(books, 'country', 'd')).toEqual([{ value: 'Danmark', count: 2 }])
})

it('suggests nothing for an empty field or for what is already written', () => {
  expect(suggestionsFor(books, 'author', ' ')).toEqual([])
  expect(suggestionsFor(books, 'author', 'Otto Falk')).toEqual([])
})

it('knows the country and the gender of an author on the shelf', () => {
  expect(detailsOf(books, 'Ida Lünd')).toEqual({ country: 'Danmark', authorGender: 'woman' })
})

it('finds the spelling on the shelf only when it differs', () => {
  expect(spelledOnShelf(books, 'ida lund')).toBe('Ida Lünd')
  expect(spelledOnShelf(books, 'Ida Lünd')).toBeNull()
  expect(spelledOnShelf(books, 'Per Eng')).toBeNull()
})

it('finds a book by its title, however it is written', () => {
  expect(bookWithTitle(books, '  haven ')?.id).toBe('Haven')
  expect(bookWithTitle(books, 'Have')).toBeUndefined()
})
