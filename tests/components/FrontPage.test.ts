import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, expect, it, vi } from 'vitest'
import { welcome as texts } from '../../src/texts/welcome'
import { press } from './user'

vi.mock('../../src/data/auth', () => import('./fakeAuth'))
vi.mock('../../src/data/library', () => import('./fakeLibrary'))
const { default: FrontPage } = await import('../../src/components/pages/FrontPage.vue')
const { router } = await import('../../src/router')

enableAutoUnmount(afterEach)

it.each([
  ['a new reader to the form for a new account', texts.join, 'sign-up'],
  ['one who has a shelf to signing in', texts.enter, undefined],
])('takes %s', async (_who, button, mode) => {
  const go = vi.spyOn(router, 'push')
  await press(mount(FrontPage, { global: { plugins: [router] } }), button)
  expect(go).toHaveBeenLastCalledWith({ path: '/sign-in', query: mode ? { mode } : {} })
})
