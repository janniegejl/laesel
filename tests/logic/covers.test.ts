import { describe, expect, it } from 'vitest'
import { coverLook, coverTitleSize, spineLook, spineSize } from '../../src/logic/covers'
import type { Book } from '../../src/logic/types'

const book = (title: string, fields: Partial<Book> = {}): Book => ({ id: 'b1', title, status: 'read', ...fields })

// Computed by the old app's own code. A change here changes the look of books that are already on a shelf.
const reference = [
  {
    book: book('Haven om natten', { author: 'Ida Lund', pages: 312 }),
    colors: ['#1f5c57', '#f0c987', '#fdf3e4'],
    look: [4, 'dots'],
    spine: [182.4, 38.48],
    title: 13.5,
  },
  {
    book: book('Fyret', { author: 'Otto Falk', genre: 'shortStory' }),
    colors: ['#b79ad6', '#3b1d5c', '#23103a'],
    look: [0, 'sun'],
    spine: [140, 16],
    title: 17,
  },
  {
    book: book('Åen & øen'),
    colors: ['#f2c4d2', '#c2456b', '#3d1230'],
    look: [6, 'door'],
    spine: [170, 36],
    title: 17,
  },
  {
    book: book('Bjerget', { author: 'Otto Falk', pages: 480 }),
    colors: ['#2f4a8a', '#ff9fb2', '#f3f1ff'],
    look: [5, 'sprout'],
    spine: [215, 45.2],
    title: 17,
  },
  {
    book: book('Regnbuehuset', { author: 'Lea Skov', size: { w: 135, h: 210, d: 22 } }),
    colors: ['#e9c15a', '#a8431c', '#33170c'],
    look: [0, 'sun'],
    spine: [185.84, 39.64],
    title: 10.8,
  },
  {
    book: book('Bjerget', { color: '#123456', motif: 'moon' }),
    colors: ['#123456', '#94a4b3', '#ffffff'],
    look: [3, 'moon'],
    spine: [170, 36],
    title: 17,
  },
  {
    book: book('Bjerget', { color: '#F2F2F2', motif: 'none' }),
    colors: ['#f2f2f2', '#73666f', '#100a12'],
    look: [3, 'none'],
    spine: [170, 36],
    title: 17,
  },
  {
    book: book('Natten'),
    colors: ['#1f5c57', '#f0c987', '#fdf3e4'],
    look: [1, 'rainbow'],
    spine: [170, 36],
    title: 17,
  },
  {
    book: book('Huset ved havet'),
    colors: ['#f2c4d2', '#c2456b', '#3d1230'],
    look: [2, 'waves'],
    spine: [170, 36],
    title: 13.5,
  },
  {
    book: book('Mørket'),
    colors: ['#efe6da', '#d9502e', '#2a1a14'],
    look: [3, 'mountains'],
    spine: [170, 36],
    title: 17,
  },
] as const

describe('covers', () => {
  it.each(reference)('draws $book.title as the old app does', ({ book: it_, colors, look, spine, title }) => {
    const [background, motifColor, text] = colors
    const [variant, motif] = look
    expect(coverLook(it_)).toEqual({ background, motifColor, text, variant, motif })
    const size = spineSize(it_)
    expect(size.height).toBeCloseTo(spine[0])
    expect(size.width).toBeCloseTo(spine[1])
    expect(coverTitleSize(it_.title)).toBeCloseTo(title)
  })

  it('gives usable sizes for a very long title without spaces and for a book with no pages', () => {
    expect(coverTitleSize('a'.repeat(500))).toBe(8.5)
    expect(spineSize(book('x', { pages: 0 }))).toEqual({ height: 170, width: 36 })
  })

  // On each side of every limit. Also computed by the old app's own code.
  it.each([
    ['#787878', '#c2c2c2', '#ffffff'],
    ['#797979', '#42353f', '#100a12'],
  ])('writes on %s in a color that can be seen', (color, motifColor, text) => {
    expect(coverLook(book('x', { color }))).toMatchObject({ motifColor, text })
  })

  it('makes the title smaller the longer it is, and when it has a long word', () => {
    const sizeOf = (length: number) => coverTitleSize(`${'abcd '.repeat(20).slice(0, length - 1)}z`)
    expect([14, 15, 28, 29, 55, 56].map(sizeOf)).toEqual([17, 13.5, 13.5, 10.5, 10.5, 8.5])
    expect([9, 14, 15, 20].map((length) => coverTitleSize('a'.repeat(length)))).toEqual([14.4, 9.3, 9, 9])
  })

  it.each([
    [{ pages: 1 }, 140, 32],
    [{ pages: 101 }, 140.2, 32],
    [{ pages: 151 }, 150.2, 32.04],
    [{ pages: 475 }, 215, 45],
    [{ pages: 799 }, 215, 57.96],
    [{ pages: 5000 }, 215, 58],
    [{ size: { w: 1, h: 100, d: 1 } }, 150, 28],
    [{ size: { w: 1, h: 178, d: 12 } }, 150, 28.44],
    [{ size: { w: 1, h: 236, d: 40 } }, 214.96, 59.8],
    [{ size: { w: 1, h: 300, d: 100 } }, 215, 60],
  ])('keeps the spine for %o on the shelf', (fields, height, width) => {
    const size = spineSize(book('x', fields))
    expect(size.height).toBeCloseTo(height)
    expect(size.width).toBeCloseTo(width)
  })

  it('gives short stories and graphic novels a slim spine, whatever their measurements', () => {
    for (const genre of ['shortStory', 'graphicNovel'] as const)
      expect(spineSize(book('x', { genre, size: { w: 135, h: 210, d: 22 } }))).toEqual({ height: 140, width: 16 })
  })

  it('puts the colors of a real cover on the spine only when they can be read', () => {
    const withCover = (text: string) =>
      book('Bjerget', { color: '#123456', coverImage: 'forsider/b1.jpg', spineColors: { text, stripe: '#ff0000' } })
    expect(spineLook(withCover('#ffffee'))).toMatchObject({ text: '#ffffee', motifColor: '#ff0000' })
    expect(spineLook(withCover('#9a9a9a')).text).toBe('#9a9a9a')
    expect(spineLook(withCover('#999999'))).toEqual(coverLook(withCover('#999999')))
    expect(spineLook({ ...withCover('#ffffee'), showDrawnCover: true }).text).toBe('#ffffff')
  })
})
