// The time before the first page is there, which can only be tried once for each copy of the router.
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { layout } from '../../src/texts/layout'
import { ready } from './fakeAuth'
import { get } from './user'

vi.mock('../../src/data/auth', () => import('./fakeAuth'))
vi.mock('../../src/data/library', () => import('./fakeLibrary'))
const { default: App } = await import('../../src/App.vue')
const { router } = await import('../../src/router')

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

it('says that it is opening, and after 10 seconds that something is wrong, with a way on', async () => {
  const reload = vi.spyOn(window.location, 'reload').mockImplementation(() => {})
  ready.value = false
  const app = mount(App, { global: { plugins: [router] } })
  await vi.advanceTimersByTimeAsync(9900)
  expect(app.text()).toContain(layout.starting)
  expect(app.text()).not.toContain(layout.startingSlowly)
  await vi.advanceTimersByTimeAsync(100)
  expect(app.text()).toContain(layout.startingSlowly)
  await get(app, 'button', layout.loadAgain).trigger('click')
  expect(reload).toHaveBeenCalledOnce()

  // It can still come by itself.
  ready.value = true
  await vi.advanceTimersByTimeAsync(100)
  expect(app.text()).not.toContain(layout.starting)
  expect(app.text()).not.toContain(layout.startingSlowly)
  expect(router.currentRoute.value.path).toBe('/sign-in')
  app.unmount()
})
