import { afterEach, expect, it, vi } from 'vitest'
import { createId } from '../../src/logic/ids'
import { idSchema } from '../../src/logic/schemas'

afterEach(() => vi.restoreAllMocks())

it('gives ids in the form of the old app that the database accepts', () => {
  const ids = Array.from({ length: 200 }, createId)
  for (const id of ids) {
    expect(id).toMatch(/^b[0-9a-z]{13}$/)
    expect(idSchema.safeParse(id).success).toBe(true)
  }
  expect(new Set(ids).size).toBe(200)
})

it('never gives the same id twice, also when chance does', () => {
  vi.spyOn(Date, 'now').mockReturnValue(1_800_000_000_000)
  let draws = 0
  vi.spyOn(crypto, 'getRandomValues').mockImplementation((bytes) => {
    draws += 1
    if (bytes instanceof Uint8Array) bytes.fill(draws < 3 ? 1 : draws)
    return bytes
  })

  expect(createId()).not.toBe(createId())
})
