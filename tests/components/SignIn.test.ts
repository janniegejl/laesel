import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, expect, it, vi } from 'vitest'
import { AppError } from '../../src/logic/appError'
import { errors } from '../../src/texts/errors'
import { signIn as texts } from '../../src/texts/signIn'

const { auth } = vi.hoisted(() => ({ auth: { signIn: vi.fn(), signUp: vi.fn(), signInWithGoogle: vi.fn() } }))
vi.mock('../../src/data/environment', () => ({ environment: 'qa', appVersion: '1.2.3' }))
vi.mock('../../src/data/auth', async () => {
  const { ref } = await import('vue')
  return { useAuth: () => ({ user: ref(null), ready: ref(true), ...auth }) }
})
vi.mock('../../src/data/library', async () => {
  const { ref } = await import('vue')
  return {
    useLibrary: () => ({ books: ref([]), dogEars: ref([]), error: ref(null), hasUnsavedChanges: ref(false) }),
  }
})
const { default: SignIn } = await import('../../src/components/pages/SignIn.vue')
const { router } = await import('../../src/router')

const show = () => mount(SignIn, { global: { plugins: [router] } })
const buttonOf = (page: ReturnType<typeof show>, text: string) => {
  const found = page.findAll('button').find((button) => button.text() === text)
  if (!found) throw new Error(`There is no button "${text}"`)
  return found
}
beforeEach(() => vi.resetAllMocks())

it('asks Google before the click is over, or the browser would block its window', () => {
  auth.signInWithGoogle.mockResolvedValue(undefined)
  const page = show()
  buttonOf(page, 'Fortsæt med Google').element.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  expect(auth.signInWithGoogle).toHaveBeenCalledOnce()
  page.unmount()
})

it('says when Læsel is not open for new users, and can be used again', async () => {
  auth.signUp.mockRejectedValue(new AppError('sign-up-closed'))
  const page = show()
  await buttonOf(page, 'Opret bruger').trigger('click')
  await page.get('form').trigger('submit')
  await flushPromises()
  expect(page.get('[role=alert]').text()).toBe(errors['sign-up-closed'])
  expect(page.get('[type=submit]').attributes('disabled')).toBeUndefined()
  page.unmount()
})

it('shows which copy of the app this is, when it is only for trying things out', () => {
  const page = show()
  expect(page.text()).toContain('QA · 1.2.3')
  page.unmount()
})

const focused = () => document.activeElement?.getAttribute('name')

it('goes on from the first field when she chooses to become a user, and tells where she is', async () => {
  const page = mount(SignIn, { attachTo: document.body, global: { plugins: [router] } })
  await buttonOf(page, 'Opret bruger').trigger('click')
  expect(focused()).toBe('email')
  const told = () => page.findAll('[role=status]').map((one) => one.text())
  expect(told()).toContain('Opret bruger')
  await buttonOf(page, 'Log ind').trigger('click')
  expect(told()).toContain('Log ind')
  page.unmount()
})

it('says that it is signing in, and goes back to the field when the password was wrong', async () => {
  let refuse: (error: AppError) => void = () => {}
  auth.signIn.mockReturnValue(
    new Promise((_, reject) => {
      refuse = reject
    }),
  )
  const page = mount(SignIn, { attachTo: document.body, global: { plugins: [router] } })
  await page.get('form').trigger('submit')
  expect(page.get('[type=submit]').text()).toBe(texts.busy['sign-in'])
  refuse(new AppError('wrong-credentials'))
  await flushPromises()
  expect(page.get('[role=alert]').text()).toBe(errors['wrong-credentials'])
  expect(focused()).toBe('password')
  expect(page.get('[type=submit]').text()).toBe('Log ind')
  page.unmount()
})
