import { beforeEach, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { AppError } from '../../src/logic/appError'
import { account } from '../../src/texts/account'
import { errors } from '../../src/texts/errors'

const { data } = vi.hoisted(() => ({ data: { deleteAccount: vi.fn<(given: unknown) => Promise<void>>() } }))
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

const onEnded = vi.fn()
const start = (uid = 'anna') => useAccountDeletion({ uid, onEnded })
beforeEach(() => {
  vi.resetAllMocks()
  user.value = { uid: 'anna' }
  useAccountEnding().ending.value = null
})

it('asks for Google at once, or the browser would block its window', async () => {
  let finish = () => {}
  data.deleteAccount.mockReturnValue(
    new Promise<void>((done) => {
      finish = done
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
  data.deleteAccount.mockResolvedValueOnce()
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
  ['succeeds', () => Promise.resolve(), true],
  ['ends without an answer', () => Promise.reject(new AppError('sign-in-unknown')), false],
])('tells nobody how it went when another user was signed in before it %s', async (_, end, isCertain) => {
  let finish = () => {}
  data.deleteAccount.mockImplementation(async () => {
    await new Promise<void>((done) => {
      finish = done
    })
    // Firebase signs out whoever is there.
    user.value = null
    await end()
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

it('says what it waits for, which is Google first when she uses that', async () => {
  const { runningText } = useAccountEnding()
  expect(runningText.value).toBe('')
  let finish = () => {}
  data.deleteAccount.mockImplementation(
    () =>
      new Promise<void>((done) => {
        finish = done
      }),
  )
  const first = start().remove({ method: 'google' })
  expect(runningText.value).toBe(account.deletion.runningWithGoogle)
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
      .mockResolvedValueOnce()
    const { remove, error, stillInterrupted } = start('fie')
    user.value = { uid: 'fie' }
    await remove({ method: 'google' })
    // Once is enough.
    expect([error.value, stillInterrupted.value]).toEqual([errors['deletion-interrupted'], ''])
    await remove({ method: 'google' })
    expect(error.value).not.toBe('')
    expect(error.value).not.toMatch(/ikke slettet/)
    expect(stillInterrupted.value).toBe(errors['deletion-interrupted'])
    await remove({ method: 'google' })
    expect(stillInterrupted.value).toBe('')
  },
)
