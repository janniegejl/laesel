import { mount } from '@vue/test-utils'
import { expect, it } from 'vitest'
import { FORBIDDEN } from '../../scripts/checks/build-output.mjs'
import ComponentGallery from '../../src/components/pages/ComponentGallery.vue'
import { router } from '../../src/router'
import { gallery } from '../../src/texts/gallery'

// With a new title or route name the check of the built app would look for something that is never there.
it('is known to the check that keeps it away from real users', () => {
  expect(
    mount(ComponentGallery, { global: { plugins: [router] } })
      .get('h1')
      .text(),
  ).toBe(gallery.title)
  expect(Object.keys(FORBIDDEN)).toContain(gallery.title)
  expect(Object.keys(FORBIDDEN)).toContain(router.resolve('/components').name)
})
