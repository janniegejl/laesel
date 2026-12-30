import { describe, expect, it } from 'vitest'
import { galleryOf, largeQuoteOf, mixed, renamed, searchDogEars } from '../../src/logic/dogEarView'
import type { DogEar, StoredBook } from '../../src/logic/types'

const books: StoredBook[] = [
  { id: 'a', title: 'Haven', author: 'Auður Ólafsdóttir', status: 'read' },
  { id: 'b', title: 'Broen', author: 'Bo Å', status: 'read' },
]
const ear = (changes: Partial<DogEar> & Pick<DogEar, 'id'>): DogEar => ({
  bookId: 'a',
  kind: 'quote',
  ...changes,
})

describe('search', () => {
  const all = [ear({ id: '1', text: 'På vandet' }), ear({ id: '2', bookId: 'b', characterName: 'Åse', text: 'x' })]
  const found = (query: string) => searchDogEars(all, books, query).map(({ id }) => id)

  it('looks in the text, the person, the title and the author, and ignores accents', () => {
    expect(found('vandet')).toEqual(['1'])
    expect(found('åse')).toEqual(['2'])
    expect(found('broen')).toEqual(['2'])
    expect(found('olafsdottir')).toEqual(['1'])
  })

  it('does not take å for a', () => {
    expect(found('pa')).toEqual([])
    expect(found('på')).toEqual(['1'])
  })
})

describe('order', () => {
  const all = ['1', '2', '3', '4', '5', '6'].map((id) => ear({ id }))

  it('is the same for the same draw, and holds everything', () => {
    expect(mixed(all, 'x')).toEqual(mixed(all, 'x'))
    expect(
      mixed(all, 'x')
        .map(({ id }) => id)
        .toSorted((a, b) => a.localeCompare(b)),
    ).toEqual(['1', '2', '3', '4', '5', '6'])
  })
})

describe('the large quote', () => {
  const long = ear({ id: 'long', text: 'a'.repeat(400) })
  const short = ear({ id: 'short', text: 'kort' })
  const other = ear({ id: 'other', text: 'også kort' })
  const note = ear({ id: 'note', kind: 'note', text: 'en note' })

  it('is a short quote, and another one when she asks for it', () => {
    const first = largeQuoteOf([long, short, other, note], 'x')
    expect([short, other]).toContain(first)
    expect(largeQuoteOf([long, short, other, note], 'x', first?.id)).not.toBe(first)
  })

  it('is a long one when there is nothing else, and never a note', () => {
    expect(largeQuoteOf([long, note], 'x')).toBe(long)
    expect(largeQuoteOf([note], 'x')).toBeUndefined()
  })
})

describe('the people', () => {
  it('gathers the notes about a person, and counts what they say, also without a note', () => {
    const notes = [
      ear({ id: '1', kind: 'character', characterName: 'Fru Holm', page: 40, text: 'to' }),
      ear({ id: '2', kind: 'character', characterName: 'fru holm ', page: 3, text: 'en' }),
      ear({ id: '3', characterName: 'Fru Holm', text: 'citat' }),
      ear({ id: '4', characterName: 'Tante', text: 'citat' }),
      ear({ id: '5', bookId: 'b', characterName: 'Tante', text: 'citat' }),
    ]

    expect(
      galleryOf(notes).map(({ bookId, name, notes: about, quotes }) => [bookId, name, about.map((n) => n.id), quotes]),
    ).toEqual([
      ['a', 'Fru Holm', ['2', '1'], 1],
      ['a', 'Tante', [], 1],
      ['b', 'Tante', [], 1],
    ])
  })

  it('lets a corrected name follow their quotes and other notes in the same book', () => {
    const all = [
      ear({ id: '1', kind: 'character', characterName: 'Holm' }),
      ear({ id: '2', characterName: 'holm', text: 'citat' }),
      ear({ id: '3', bookId: 'b', characterName: 'Holm', text: 'citat' }),
    ]

    expect(renamed(all.slice(1), { bookId: 'a', from: 'Holm', to: 'Fru Holm' })).toEqual([
      { before: all[1], after: { ...all[1], characterName: 'Fru Holm' } },
    ])
  })

  it('renames nobody else when the new name is already another person there', () => {
    const all = [ear({ id: '1', characterName: 'Holm' }), ear({ id: '2', characterName: 'Tante' })]

    expect(renamed(all, { bookId: 'a', from: 'Holm', to: 'tante ' })).toEqual([])
    expect(renamed(all, { bookId: 'a', from: 'Holm', to: 'HOLM' })).toHaveLength(1)
  })
})
