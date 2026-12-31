import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AppError } from '../../src/logic/appError'
import { auth } from '../../src/texts/auth'
import { errors } from '../../src/texts/errors'
import { layout } from '../../src/texts/layout'
import { signIn as texts } from '../../src/texts/signIn'
import { calls } from './fakeAuth'
import { errorsOn, get, has, keyboard, placesRead, press, settle, submit } from './user'

const VERSION = '1.2.3'
const on = vi.hoisted(() => ({ signInProviders: ['google', 'apple'] }))
vi.mock('../../src/data/environment', () => ({
  environment: 'qa',
  appVersion: VERSION,
  isFeatureOn: () => true,
  get signInProviders() {
    return on.signInProviders
  },
}))
vi.mock('../../src/data/auth', () => import('./fakeAuth'))
vi.mock('../../src/data/library', () => import('./fakeLibrary'))
const { default: SignIn } = await import('../../src/components/pages/SignIn.vue')
const { router } = await import('../../src/router')

const show = () => mount(SignIn, { attachTo: document.body, global: { plugins: [router] } })
enableAutoUnmount(afterEach)
beforeEach(() => {
  vi.resetAllMocks()
  on.signInProviders = ['google', 'apple']
})

it.each(['google', 'apple'] as const)(
  'asks %s before the click is over, or the browser would block its window',
  (provider) => {
    const button = get(show(), 'button', auth.continueWith[provider])
    button.element.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(calls.signInWith).toHaveBeenCalledExactlyOnceWith(provider)
  },
)

it('does not offer a way that is switched off', () => {
  on.signInProviders = ['google']
  const page = show()
  expect(has(page, 'button', auth.continueWith.google)).toBe(true)
  expect(has(page, 'button', auth.continueWith.apple)).toBe(false)
})

it('says when Læsel is not open for new users, and can be used again', async () => {
  calls.signUp.mockRejectedValue(new AppError('sign-up-closed'))
  const page = show()
  await press(page, auth.signUp)
  await submit(page)
  expect(errorsOn(page)).toEqual([errors['sign-up-closed']])
  expect(get(page, 'button', texts.title['sign-up']).element.disabled).toBe(false)
})

it('shows which copy of the app this is, when it is only for trying things out', () => {
  expect(show().text()).toContain(layout.qa(VERSION))
})

it('goes on from the first field when she chooses to become a user, and tells where she is', async () => {
  const page = show()
  const told = () => placesRead(page).map((place) => place.textContent.trim())
  await press(page, auth.signUp)
  expect(keyboard()).toBe(auth.email)
  expect(told()).toContain(texts.title['sign-up'])
  await press(page, auth.signIn)
  expect(told()).toContain(texts.title['sign-in'])
})

it('says that it is signing in, and goes back to the field when the password was wrong', async () => {
  let refuse: (error: AppError) => void = () => {}
  calls.signIn.mockReturnValue(
    new Promise((_, reject) => {
      refuse = reject
    }),
  )
  const page = show()
  await submit(page)
  expect(has(page, 'button', texts.busy['sign-in'])).toBe(true)
  refuse(new AppError('wrong-credentials'))
  await settle()
  expect(errorsOn(page)).toEqual([errors['wrong-credentials']])
  expect(keyboard()).toBe(auth.passcode)
  expect(has(page, 'button', texts.title['sign-in'])).toBe(true)
})

it('opens on the form for a new account when the address asks for it', async () => {
  await router.push('/sign-in?mode=sign-up')
  await submit(show())
  expect(calls.signUp).toHaveBeenCalledOnce()
  expect(calls.signIn).not.toHaveBeenCalled()
  await router.push('/sign-in')
})
