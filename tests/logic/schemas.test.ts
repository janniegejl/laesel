import { afterEach, expect, it, vi } from 'vitest'

afterEach(() => vi.unstubAllGlobals())

it('never makes code from text, which the security headers refuse', async () => {
  const makeCode = vi.fn(function () {
    throw new EvalError('refused')
  })
  vi.stubGlobal('Function', makeCode)
  const { goalsSchema } = await import('../../src/logic/schemas')
  expect(goalsSchema.safeParse({ goalsByYear: { 2026: 12 } }).success).toBe(true)
  expect(makeCode).not.toHaveBeenCalled()
})
