import { expect, it } from 'vitest'
import { createId } from '../../src/logic/ids'
import { idSchema } from '../../src/logic/schemas'

it('gives ids in the form of the old app that the database accepts', () => {
  const ids = Array.from({ length: 200 }, createId)
  for (const id of ids) {
    expect(id).toMatch(/^b[0-9a-z]{13}$/)
    expect(idSchema.safeParse(id).success).toBe(true)
  }
  expect(new Set(ids).size).toBe(200)
})
