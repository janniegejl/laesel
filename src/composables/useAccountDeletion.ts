import { ref, shallowReactive, watch, type Ref } from 'vue'
import { deleteAccount, type Credentials } from '../data/account'
import { running } from '../data/running'
import { AppError } from '../logic/appError'
import { account } from '../texts/account'
import { errors } from '../texts/errors'
import { errorText } from '../texts/errorText'

/** The users who may have lost some of it, so they are told until it is done, also after signing in again. */
const interrupted = shallowReactive(new Set<string>())

export interface UseAccountDeletion {
  /** Call it straight from a click: Google's window is opened at once. Runs again after an interruption. */
  remove: (credentials: Credentials) => Promise<void>
  /** Empty when nothing went wrong. */
  error: Readonly<Ref<string>>
}

export function useAccountDeletion(given: {
  uid: string
  /** The books are gone and she is signed out. `isCertain` when the sign-in is known to be gone too. */
  onEnded: (ending: { message: string; isCertain: boolean }) => void
}): UseAccountDeletion {
  const { uid } = given
  const error = ref(interrupted.has(uid) ? errors['deletion-interrupted'] : '')
  // She can be back before the one that was interrupted has ended.
  watch(
    () => interrupted.has(uid),
    (isHalfDone) => {
      if (isHalfDone) error.value = errors['deletion-interrupted']
    },
  )

  async function remove(credentials: Credentials) {
    if (running.value === 'deletion') return
    error.value = ''
    try {
      await deleteAccount(credentials)
      interrupted.delete(uid)
      given.onEnded({ message: account.deletion.done, isCertain: true })
    } catch (problem) {
      const code = problem instanceof AppError ? problem.code : 'unknown'
      if (code === 'deletion-interrupted') interrupted.add(uid)
      if (code === 'sign-in-unknown') given.onEnded({ message: errorText(problem), isCertain: false })
      else error.value = errorText(problem)
    }
  }
  return { remove, error }
}
