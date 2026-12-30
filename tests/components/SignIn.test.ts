import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, expect, it, vi } from 'vitest'
import { AppError } from '../../src/logic/appError'
import { errors } from '../../src/texts/errors'

const { auth } = vi.hoisted(() => ({ auth: { signUp: vi.fn(), signInWithGoogle: vi.fn() } }))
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
