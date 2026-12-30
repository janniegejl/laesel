import { computed, ref, shallowRef, watch, type ComputedRef, type Ref, type ShallowRef } from 'vue'
import { deleteAccount, type Credentials } from '../data/account'
import { useAuth } from '../data/auth'
import { interruptedDeletionOf } from '../data/interruptedDeletions'
import { running } from '../data/running'
import { AppError } from '../logic/appError'
import type { Provider } from '../logic/signInProviders'
import { account } from '../texts/account'
import { errors } from '../texts/errors'
import { errorText } from '../texts/errorText'

export interface AccountEnding {
  message: string
  /** The server has said that everything is gone. Otherwise the sign-in may still be there. */
  isCertain: boolean
}
/** How it went, to be told on the page for signing in until someone does. */
const ending = shallowRef<AccountEnding | null>(null)

const windowFrom = ref<Provider>()
/** Nobody tells when the window of Google or Apple is closed, so with that the text is true both before and after. */
const runningText = computed(() => {
  if (running.value !== 'deletion') return ''
  const { running: withPassword, runningWith } = account.deletion
  return windowFrom.value ? runningWith[windowFrom.value] : withPassword
})

/** For every page. */
export const useAccountEnding = (): {
  ending: ShallowRef<AccountEnding | null>
  /** While an account is being deleted. Otherwise empty. */
  runningText: ComputedRef<string>
} => ({ ending, runningText })

/** Whether another user has been signed in here since. Firebase can have signed them out again. */
function watchForOthers(uid: string) {
  const { user } = useAuth()
  let wasAlone = true
  const stop = watch(
    () => user.value?.uid,
    (now) => {
      if (now && now !== uid) wasAlone = false
    },
    { flush: 'sync', immediate: true },
  )
  return () => {
    stop()
    return wasAlone
  }
}

/** On this page some of it has to be said in another way than where she signs in. */
function problemText(problem: unknown): string {
  const problems: Partial<Record<string, string>> = account.deletion.problems
  return (problem instanceof AppError && problems[problem.code]) || errorText(problem)
}

export interface UseAccountDeletion {
  /** Call it straight from a click: the window of Google or Apple is opened at once. Runs again after an interruption. */
  remove: (credentials: Credentials) => Promise<void>
  /** Empty when nothing went wrong. */
  error: Readonly<Ref<string>>
  /** An earlier attempt may have deleted something, and `error` is about something else now. Otherwise empty. */
  stillInterrupted: ComputedRef<string>
}

export function useAccountDeletion(given: {
  uid: string
  /**
   * The books are gone and she is signed out. `isCertain` when the sign-in is known to be gone too. `wasAlone` when
   * nobody else has been signed in here meanwhile: only then is it told, with `ending`.
   */
  onEnded: (how: { isCertain: boolean; wasAlone: boolean }) => void
}): UseAccountDeletion {
  const { uid } = given
  const { isInterrupted, begin, end: endAttempt, forget } = interruptedDeletionOf(uid)
  const error = ref(isInterrupted.value ? errors['deletion-interrupted'] : '')
  let hasEnded = false
  // She can be back before the one that was interrupted has ended.
  watch(isInterrupted, (isHalfDone) => {
    if (isHalfDone && !hasEnded) error.value = errors['deletion-interrupted']
  })

  async function remove(credentials: Credentials) {
    if (running.value === 'deletion') return
    error.value = ''
    windowFrom.value = credentials.method === 'password' ? undefined : credentials.method
    const seen = watchForOthers(uid)
    const end = (told: AccountEnding) => {
      hasEnded = true
      const wasAlone = seen()
      if (wasAlone) ending.value = told
      given.onEnded({ isCertain: told.isCertain, wasAlone })
    }
    begin()
    try {
      const { staysAtApple } = await deleteAccount(credentials)
      forget()
      const { done, staysAtApple: appleText } = account.deletion
      end({ message: staysAtApple ? `${done} ${appleText}` : done, isCertain: true })
    } catch (problem) {
      const code = problem instanceof AppError ? problem.code : 'unknown'
      // Without an answer about the sign-in it can still be there, and then the account has to be deleted again.
      const isHalfDone = code === 'deletion-interrupted' || code === 'sign-in-unknown'
      endAttempt(isHalfDone ? 'interrupted' : 'nothing-deleted')
      if (code === 'sign-in-unknown') end({ message: errorText(problem), isCertain: false })
      else error.value = problemText(problem)
    } finally {
      seen()
    }
  }
  const stillInterrupted = computed(() => {
    const text = errors['deletion-interrupted']
    return isInterrupted.value && error.value !== text ? text : ''
  })
  return { remove, error, stillInterrupted }
}
