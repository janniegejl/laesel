import { it } from 'vitest'
import { matches } from '../../src/logic/sortBooks'
import { works } from './helpers'

const slow = { timeout: 20_000 }

it('uses a shared function', works)
it('has more time', slow, works)
it('finds a book', { ...slow, concurrent: true }, ({ expect }) => {
  expect(matches({ id: 'a', title: 'Emma', author: 'Jane Austen', format: 'paper' }, 'emma')).toBe(true)
})
