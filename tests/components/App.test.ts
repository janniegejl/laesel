// The time before the first page is there, which can only be tried once for each copy of the router.
import { readFileSync } from 'node:fs'
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { layout } from '../../src/texts/layout'

vi.mock('../../src/data/auth', async () => {
  const { ref } = await import('vue')
  const state = { user: ref(null), ready: ref(false) }
  return { useAuth: () => state }
})
vi.mock('../../src/data/library', async () => {
  const { ref } = await import('vue')
  const library = {
    books: ref([]),
    error: ref(null),
    hasUnsavedChanges: ref(false),
    refusedChanges: ref([]),
    hasRefusedChanges: ref(false),
  }
  return { useLibrary: () => library }
})
const { default: App } = await import('../../src/App.vue')
const { router } = await import('../../src/router')
const { useAuth } = await import('../../src/data/auth')
const { ready } = useAuth() as unknown as { ready: { value: boolean } }

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

it('says that it is opening, and after 10 seconds that something is wrong, with a way on', async () => {
  const reload = vi.spyOn(window.location, 'reload').mockImplementation(() => {})
  const app = mount(App, { global: { plugins: [router] } })
  await vi.advanceTimersByTimeAsync(9900)
  expect(app.text()).toBe(layout.starting)
  await vi.advanceTimersByTimeAsync(100)
  expect(app.text()).toContain(layout.startingSlowly)
  const button = app.get('button')
  expect(button.text()).toBe(layout.loadAgain)
  await button.trigger('click')
  expect(reload).toHaveBeenCalledOnce()

  // It can still come by itself.
  ready.value = true
  await vi.advanceTimersByTimeAsync(100)
  expect(app.text()).not.toContain(layout.starting)
  expect(app.text()).not.toContain(layout.startingSlowly)
  expect(router.currentRoute.value.path).toBe('/sign-in')
  app.unmount()
})

it('says that it is opening before the script is here, in the same words', () => {
  const page = new DOMParser().parseFromString(readFileSync('index.html', 'utf8'), 'text/html')
  expect(page.querySelector('#app')?.textContent.trim()).toBe(layout.starting)
  // The security headers stop these.
  expect(page.querySelectorAll('style, [style], script:not([src])')).toHaveLength(0)
})
