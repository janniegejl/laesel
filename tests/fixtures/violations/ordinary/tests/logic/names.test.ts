import { expect, it } from 'vitest'
import { shelf } from '../../src/texts/shelf'

const filters = { only: 'unread', status: { todo: 1, done: 2 } }
const { only } = filters
it('reads names', () => {
  expect([only, filters.only]).toEqual(['unread', 'unread'])
  expect(filters.status.todo).toBe(1)
  expect(shelf.retry).toBe('Prøv igen')
})
