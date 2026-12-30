import { FirebaseError } from 'firebase/app'
import { afterEach, expect, it, vi } from 'vitest'
import { toServerError, within } from '../../src/data/server'
import { AppError } from '../../src/logic/appError'

afterEach(() => vi.useRealTimers())

// The emulator tests shorten these.
it.each([
  ['saving', 5],
  ['short', 10],
  ['long', 120],
] as const)('waits for an answer (%s) for %i seconds and no longer', async (limit, seconds) => {
  vi.useFakeTimers()
  let code = ''
  void within(new Promise(() => {}), limit).catch((error: unknown) => {
    code = toServerError(error).code
  })
  await vi.advanceTimersByTimeAsync(seconds * 1000 - 1)
  expect(code).toBe('')
  await vi.advanceTimersByTimeAsync(1)
  expect(code).toBe('offline')
  expect(await within(Promise.resolve('here'))).toBe('here')
  expect(vi.getTimerCount()).toBe(0)
})

it('tells a missing connection from a mistake', () => {
  const codeOf = (error: unknown) => toServerError(error).code
  expect(['unknown', 'unavailable'].map((code) => codeOf(new FirebaseError(code, 'x')))).toEqual(['offline', 'offline'])
  expect(codeOf(new FirebaseError('resource-exhausted', 'x'))).toBe('unknown')
  expect(codeOf(new TypeError('x'))).toBe('unknown')
  expect(codeOf(new AppError('signed-out'))).toBe('signed-out')
})
