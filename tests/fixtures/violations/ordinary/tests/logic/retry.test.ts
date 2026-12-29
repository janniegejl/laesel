import { expect, it, vi } from 'vitest'

interface Options {
  retry: number
  only?: string[]
}

const send = vi.fn((options: Options) => options.retry)
const queue = { skip: 3, todo: ['a'], fail: () => 'failed' }

it('passes the number of attempts on', () => {
  const { retry } = { retry: 2 }
  expect(send({ retry, only: ['a'] })).toBe(2)
  expect(send).toHaveBeenCalledWith({ retry: 2, only: ['a'] })
  expect([queue.skip, queue.todo.length, queue.fail()]).toEqual([3, 1, 'failed'])
})

it.each([{ name: 'first', retry: 1 }])('reads $name', ({ name, retry }) => {
  expect([name, retry]).toEqual(['first', 1])
})
