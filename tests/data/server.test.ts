import { FirebaseError } from 'firebase/app'
import { afterEach, expect, it, vi } from 'vitest'
import { toServerError, within } from '../../src/data/server'
import { AppError } from '../../src/logic/appError'

afterEach(() => vi.useRealTimers())

it('does not wait for ever for an answer', async () => {
  vi.useFakeTimers()
  const answer = within(new Promise(() => {}), 'short')
  const outcome = expect(answer).rejects.toMatchObject({ code: 'offline' })
  await vi.advanceTimersByTimeAsync(10_000)
  await outcome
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
