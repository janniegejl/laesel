import { expect, it } from 'vitest'
import { barcodeOf } from '../../src/logic/barcode'
import { readingLines } from '../../src/logic/bookView'
import type { Book } from '../../src/logic/types'

it('has one line for each time the book is read, and says when it is read again', () => {
  const book: Book = {
    id: 'a',
    title: 'Haven',
    status: 'reading',
    started: '2026-05-01',
    previousReads: [{ finished: '2025-02-02' }, { finished: '2020' }],
  }
  expect(readingLines(book)).toEqual([
    { kind: 'read', date: '2020' },
    { kind: 'reread', date: '2025-02-02' },
    { kind: 'started', date: '2026-05-01' },
  ])
  expect(readingLines({ id: 'b', title: 'Fyret', status: 'read', finished: '2026-01-01', readBefore: true })).toEqual([
    { kind: 'reread', date: '2026-01-01' },
  ])
})

it('draws the bars of an ISBN as EAN-13 does, and none for a number that is not one', () => {
  expect(barcodeOf('590-1234-12345-7')).toBe(
    '10100010110100111011001100100110111101001110101010110011011011001000010101110010011101000100101',
  )
  expect(barcodeOf('12345')).toBeNull()
})
