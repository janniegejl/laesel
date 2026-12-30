import { expect, it } from 'vitest'
import { FORBIDDEN } from '../../scripts/checks/build-output.mjs'
import { gallery } from '../../src/texts/gallery'

// With a new title the check of the built app would look for something that is never there.
it('has the title that the check looks for, which keeps the page away from real users', () => {
  expect(Object.keys(FORBIDDEN)).toContain(gallery.title)
})
