import { expect, it } from 'vitest'
import { FORBIDDEN } from '../../scripts/checks/build-output.mjs'
import { router } from '../../src/router'

// With a new name the check of the built app would look for something that is never there.
it('has the address that the check looks for, which keeps the page away from real users', () => {
  expect(Object.keys(FORBIDDEN)).toContain(router.resolve('/components').name)
})
