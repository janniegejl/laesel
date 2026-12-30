import { expect, it } from 'vitest'
import { rainbowSorted } from '../../src/logic/rainbow'
import type { Book } from '../../src/logic/types'

const book = (color: string): Book => ({ id: color, title: color, status: 'read', color })

it('goes from yellow through green, blue, purple, pink, red, orange and brown to the pale, grey and black', () => {
  const inOrder = [
    '#f2c200',
    '#3f9b4a',
    '#2a6fd0',
    '#7a3fa0',
    '#e0559a',
    '#d02a2a',
    '#e8761a',
    '#6b4426',
    '#f4eee2',
    '#808080',
    '#101010',
  ]
  const shelved = rainbowSorted(inOrder.toReversed().map(book))
  expect(shelved.map(({ color }) => color)).toEqual(inOrder)
})
