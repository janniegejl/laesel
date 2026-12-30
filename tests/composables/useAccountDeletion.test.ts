import { beforeEach, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { AppError } from '../../src/logic/appError'
import { account } from '../../src/texts/account'
import { errors } from '../../src/texts/errors'

const { data } = vi.hoisted(() => ({
  data: { deleteAccount: vi.fn<(given: unknown) => Promise<{ staysAtApple: boolean }>>() },
}))
vi.mock('../../src/data/account', async () => {
  const { runAlone } = await import('../../src/data/running')
  return { deleteAccount: (given: unknown) => runAlone('deletion', () => data.deleteAccount(given)) }
})
vi.mock('../../src/data/auth', async () => {
  const { ref } = await import('vue')
  const user = ref<{ uid: string } | null>(null)
  return { useAuth: () => ({ user }) }
})
const { useAuth } = await import('../../src/data/auth')
const { user } = useAuth() as unknown as { user: { value: { uid: string } | null } }
const { useAccountDeletion, useAccountEnding } = await import('../../src/composables/useAccountDeletion')

const GONE = { staysAtApple: false }
const onEnded = vi.fn()
const start = (uid = 'anna') => useAccountDeletion({ uid, onEnded })
beforeEach(() => {
  vi.resetAllMocks()
  data.deleteAccount.mockResolvedValue(GONE)
  user.value = { uid: 'anna' }
  useAccountEnding().ending.value = null
})

it('asks for Google at once, or the browser would block its window', async () => {
  let finish = () => {}
  data.deleteAccount.mockReturnValue(
    new Promise((done) => {
      finish = () => done(GONE)
    }),
  )
  const { remove, error } = start()
  const removing = remove({ method: 'google' })
  expect(data.deleteAccount).toHaveBeenCalledWith({ method: 'google' })
  // A second click changes nothing.
  await remove({ method: 'google' })
  expect(data.deleteAccount).toHaveBeenCalledOnce()
  expect(onEnded).not.toHaveBeenCalled()
  finish()
  await removing
  expect(onEnded).toHaveBeenCalledExactlyOnceWith({ isCertain: true, wasAlone: true })
  expect(useAccountEnding().ending.value).toEqual({ message: account.deletion.done, isCertain: true })
  expect(error.value).toBe('')
})

it('can be run again after it was interrupted, and keeps that for the same user', async () => {
  data.deleteAccount.mockRejectedValueOnce(new AppError('deletion-interrupted'))
  const { remove, error } = start()
  const back = start()
  await remove({ method: 'google' })
  // Also when she was signed out and is back before it ended.
  await nextTick()
  expect(back.error.value).toBe(errors['deletion-interrupted'])
  expect(onEnded).not.toHaveBeenCalled()
  expect(error.value).toBe(errors['deletion-interrupted'])
  expect(start('bo').error.value).toBe('')
  expect(start().error.value).toBe(errors['deletion-interrupted'])
  data.deleteAccount.mockResolvedValueOnce(GONE)
  await remove({ method: 'google' })
  expect(onEnded).toHaveBeenCalledOnce()
  expect(error.value).toBe('')
})

it('forgets what went wrong when nothing was deleted', async () => {
  data.deleteAccount.mockRejectedValueOnce(new AppError('wrong-credentials'))
  const { remove, error } = start()
  await remove({ method: 'google' })
  expect(error.value).toBe(account.deletion.problems['wrong-credentials'])
  expect(start().error.value).toBe('')
})

it('never says that all is deleted when nobody knows whether the sign-in is gone', async () => {
  data.deleteAccount.mockRejectedValueOnce(new AppError('sign-in-unknown'))
  const { remove, error } = start()
  await remove({ method: 'google' })
  expect(onEnded).toHaveBeenCalledExactlyOnceWith({ isCertain: false, wasAlone: true })
  expect(useAccountEnding().ending.value).toEqual({ message: errors['sign-in-unknown'], isCertain: false })
  expect(error.value).toBe('')
})

it('remembers that something is deleted when nobody knows about the sign-in, until the account is', async () => {
  user.value = { uid: 'eva' }
  data.deleteAccount.mockRejectedValueOnce(new AppError('sign-in-unknown'))
  await start('eva').remove({ method: 'google' })
  const back = start('eva')
  expect(back.error.value).toBe(errors['deletion-interrupted'])
  await back.remove({ method: 'google' })
  expect(start('eva').error.value).toBe('')
})

it.each([
  ['succeeds', () => Promise.resolve(GONE), true],
  ['ends without an answer', () => Promise.reject(new AppError('sign-in-unknown')), false],
])('tells nobody how it went when another user was signed in before it %s', async (_, end, isCertain) => {
  let finish = () => {}
  data.deleteAccount.mockImplementation(async () => {
    await new Promise<void>((done) => {
      finish = done
    })
    // Firebase signs out whoever is there.
    user.value = null
    return end()
  })
  const { remove } = start()
  const removing = remove({ method: 'google' })
  user.value = null
  user.value = { uid: 'bo' }
  finish()
  await removing
  expect(useAccountEnding().ending.value).toBeNull()
  expect(onEnded).toHaveBeenCalledExactlyOnceWith({ isCertain, wasAlone: false })
})

it('says so when Apple may still have Læsel on its list, as only she can take it away then', async () => {
  data.deleteAccount.mockResolvedValue({ staysAtApple: true })
  await start().remove({ method: 'apple' })
  expect(useAccountEnding().ending.value).toEqual({
    message: `${account.deletion.done} ${account.deletion.staysAtApple}`,
    isCertain: true,
  })
})

it.each(['google', 'apple'] as const)('says what it waits for, which is the window of %s first', async (method) => {
  const { runningText } = useAccountEnding()
  expect(runningText.value).toBe('')
  let finish = () => {}
  data.deleteAccount.mockImplementation(
    () =>
      new Promise((done) => {
        finish = () => done(GONE)
      }),
  )
  const first = start().remove({ method })
  expect(runningText.value).toBe(account.deletion.runningWith[method])
  finish()
  await first
  expect(runningText.value).toBe('')
  const second = start().remove({ method: 'password', password: 'made-up' })
  expect(runningText.value).toBe(account.deletion.running)
  finish()
  await second
})

it.each(['popup-closed', 'other-account', 'wrong-credentials', 'offline'] as const)(
  'does not say that nothing is deleted when some of it may be, after %s',
  async (code) => {
    data.deleteAccount
      .mockRejectedValueOnce(new AppError('deletion-interrupted'))
      .mockRejectedValueOnce(new AppError(code))
      .mockResolvedValueOnce(GONE)
    const { remove, error, stillInterrupted } = start('fie')
    user.value = { uid: 'fie' }
    await remove({ method: 'google' })
    // Once is enough.
    expect([error.value, stillInterrupted.value]).toEqual([errors['deletion-interrupted'], ''])
    await remove({ method: 'google' })
    // The texts for signing in say that nothing is deleted.
    expect(error.value).toBe(code === 'offline' ? errors.offline : account.deletion.problems[code])
    expect(stillInterrupted.value).toBe(errors['deletion-interrupted'])
    await remove({ method: 'google' })
    expect(stillInterrupted.value).toBe('')
  },
)
