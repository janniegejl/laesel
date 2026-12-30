import { it } from 'vitest'
import { matches } from '../../src/logic/sortBooks'
import { withShelf, works } from './helpers'

const slow = { timeout: 20_000 }
const PATIENCE = 2 * 10_000

it('uses a shared function', works)
it('has more time', slow, works)
it('finds a book', { ...slow, concurrent: true }, ({ expect }) => {
  expect(matches({ id: 'a', title: 'Emma', author: 'Jane Austen', format: 'paper' }, 'emma')).toBe(true)
})
it(
  'wraps its function and has more time',
  withShelf(() => {
    works()
  }),
  10_000,
)
it('has a named time limit', withShelf(works), PATIENCE)
