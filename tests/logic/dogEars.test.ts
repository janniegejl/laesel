import { describe, expect, it } from 'vitest'
import { EMPTY_DRAFT, draftOf, namesIn, problemOf, toDogEar } from '../../src/logic/dogEars'
import type { DogEar } from '../../src/logic/types'

const quote = { ...EMPTY_DRAFT, bookId: 'b1', text: ' Havet svarede ikke. ' }

describe('a draft of a dog-ear', () => {
  it('needs a book', () => {
    expect(problemOf({ ...quote, bookId: '' })).toBe('book')
  })

  it('needs a text for a quote, and only a name for a person', () => {
    expect(problemOf({ ...quote, text: '  ' })).toBe('text')
    expect(problemOf({ ...quote, kind: 'character', text: 'Sejler.' })).toBe('name')
    expect(problemOf({ ...quote, kind: 'character', name: 'Vera', text: '' })).toBeNull()
  })

  it('refuses a page that is not a whole number above zero', () => {
    for (const page of ['0', '1.5', '-2', 'ti', '100001']) expect(problemOf({ ...quote, page })).toBe('page')
    expect(problemOf({ ...quote, page: '12' })).toBeNull()
  })

  it('leaves out what is not filled in', () => {
    expect(toDogEar(quote, 'e1', 5)).toStrictEqual({
      id: 'e1',
      bookId: 'b1',
      kind: 'quote',
      text: 'Havet svarede ikke.',
      addedAt: 5,
    })
  })

  it('keeps a note without the name that was typed for a quote', () => {
    expect(toDogEar({ ...quote, kind: 'note', name: 'Vera' }, 'e1', 5)).not.toHaveProperty('characterName')
  })

  it('comes back from a saved dog-ear', () => {
    const saved: DogEar = { id: 'e1', bookId: 'b1', kind: 'quote', text: 'Ja.', characterName: 'Vera', page: 3 }
    expect(draftOf(saved)).toStrictEqual({ bookId: 'b1', kind: 'quote', text: 'Ja.', name: 'Vera', page: '3' })
  })

  it('suggests each name from the same book once', () => {
    const ear = (bookId: string, characterName: string): DogEar => ({ id: 'x', bookId, kind: 'quote', characterName })
    expect(namesIn('b1', [ear('b1', 'Vera'), ear('b1', 'Vera'), ear('b2', 'Otto'), ear('b1', 'Anna')])).toStrictEqual([
      'Anna',
      'Vera',
    ])
  })
})
