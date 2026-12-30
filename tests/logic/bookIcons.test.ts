import { expect, it } from 'vitest'
import { bookIcons } from '../../src/logic/bookIcons'
import type { Book, DogEar } from '../../src/logic/types'

const book: Book = { id: 'a', title: 'Haven', status: 'read', summary: 'Kort.', companionNotes: ' ' }
const ear = (id: string, kind: DogEar['kind'], bookId = 'a') => ({ id, bookId, kind }) as DogEar

it('has only what there is something behind, in the same order, with the dog-ears counted', () => {
  const ears = [ear('1', 'note'), ear('2', 'quote'), ear('3', 'quote'), ear('4', 'character', 'b')]
  expect(bookIcons(book, ears)).toEqual([
    { kind: 'summary' },
    { kind: 'quote', count: 2 },
    { kind: 'note', count: 1 },
    { kind: 'back' },
  ])
})
