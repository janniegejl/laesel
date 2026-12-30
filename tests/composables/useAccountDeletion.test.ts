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
const { useAccountDeletion } = await import('../../src/composables/useAccountDeletion')

const onEnded = vi.fn()
const start = (uid = 'anna') => useAccountDeletion({ uid, onEnded })
beforeEach(() => {
  vi.resetAllMocks()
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
  expect(onEnded).toHaveBeenCalledExactlyOnceWith({ message: account.deletion.done, isCertain: true })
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
  expect(error.value).toBe(errors['wrong-credentials'])
  expect(start().error.value).toBe('')
})

it('never says that all is deleted when nobody knows whether the sign-in is gone', async () => {
  data.deleteAccount.mockRejectedValueOnce(new AppError('sign-in-unknown'))
  const { remove, error } = start()
  await remove({ method: 'google' })
  expect(onEnded).toHaveBeenCalledExactlyOnceWith({ message: errors['sign-in-unknown'], isCertain: false })
  expect(error.value).toBe('')
})
