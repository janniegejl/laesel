// The two ways of leaving everything in this tab: signing out, and loading the page again. What is not saved yet is
// only in this tab, so both wait for it first, and she decides if it cannot be saved.
//
// Only for what she has chosen here. When she is signed out in another tab, the page must never be loaded again: then
// what she has written here would be gone.
import { computed, ref, watch, type ComputedRef } from 'vue'
import { useAuth } from '../data/auth'
import { useLibrary } from '../data/library'
import { AppError } from '../logic/appError'
import { HOME } from '../logic/signInPath'

type Purpose = 'sign-out' | 'reload'
type Step = 'none' | 'waiting' | 'asking' | 'leaving'

/** With a connection it takes a moment. */
const MS_TO_SAVE = 5000
const MS_TO_ANSWER = 3000

const step = ref<Step>('none')
const purpose = ref<Purpose>('sign-out')

const isWaiting = computed(() => step.value === 'waiting')
const isLeaving = computed(() => step.value === 'leaving')
const question = computed(() => (step.value === 'asking' ? purpose.value : null))

const stay = () => {
  step.value = 'none'
}

/** Ends when it is true, or when there is no more time. */
function waitFor(isDone: () => boolean): Promise<boolean> {
  return new Promise((done) => {
    const finish = () => {
      clearTimeout(timer)
      stop()
      done(isDone())
    }
    const timer = setTimeout(finish, MS_TO_SAVE)
    const stop = watch(isDone, finish, { flush: 'sync' })
    if (isDone()) finish()
  })
}

/** Without a connection the browser would show its own error page, and the app would be gone. */
async function isReachable(): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const noAnswer = new Promise<boolean>((done) => {
    timer = setTimeout(() => {
      done(false)
    }, MS_TO_ANSWER)
  })
  const answer = fetch(HOME, { method: 'HEAD', cache: 'no-store' }).then(
    () => true,
    () => false,
  )
  const isAnswered = await Promise.race([answer, noAnswer])
  clearTimeout(timer)
  return isAnswered
}

export interface SafeExit {
  /**
   * Waits for what is not saved, signs out and loads the page again, unless the page keeps something for another user.
   * Without a connection the page is not loaded again either. Throws an AppError if it cannot sign out.
   */
  signOut: () => Promise<void>
  /** Waits in the same way. Also for AccountSettings, when an account has been deleted. */
  loadAgain: () => Promise<void>
  /** True while it waits. Nothing on the page may be changed meanwhile. */
  isWaiting: ComputedRef<boolean>
  /** It could not be saved. Ask her, and call `leave` or `stay`. PageLayout does that for every page. */
  question: ComputedRef<Purpose | null>
  /** She leaves although something is lost. */
  leave: () => Promise<void>
  stay: () => void
  /** Nothing may stop the browser or show another page from now on. */
  isLeaving: ComputedRef<boolean>
}

export function useSafeExit(given: {
  /** Of useToast. A deletion that could be undone is then finished. */
  clearMessage: () => void
  /** Of useKeptDrafts: text from a form that is not open, which is only on this page. */
  hasDraft: () => boolean
}): SafeExit {
  const { user, signOut } = useAuth()
  const { error, hasUnsavedChanges, finishWaitingDeletes } = useLibrary()

  /**
   * Something here waits for the one who wrote it to sign in here again, so signing out must not load the page again.
   * When there is nothing else, it is not asked about either, as nothing is lost.
   */
  const isKeeping = () => given.hasDraft() || (error.value?.some(({ kind }) => kind === 'unsent') ?? false)

  /** The page stays, as when she is signed out in another tab. App.vue shows the sign-in page. */
  async function signOutHere() {
    try {
      await signOut()
    } finally {
      stay()
    }
  }

  async function leave() {
    const uid = user.value?.uid
    const isSignedOut = () => user.value?.uid !== uid || (purpose.value === 'sign-out' && !uid)
    step.value = 'waiting'
    const canLoad = isSignedOut() || (await isReachable())
    if (isSignedOut()) {
      stay()
      return
    }
    if (purpose.value === 'reload') {
      if (!canLoad) {
        stay()
        throw new AppError('offline')
      }
      step.value = 'leaving'
      location.reload()
      return
    }
    if (!canLoad || isKeeping()) {
      await signOutHere()
      return
    }
    step.value = 'leaving'
    try {
      await signOut()
    } catch (error) {
      stay()
      throw error
    }
    location.assign(HOME)
  }

  async function prepare(wanted: Purpose) {
    if (step.value !== 'none') return
    step.value = 'waiting'
    purpose.value = wanted
    const uid = user.value?.uid
    given.clearMessage()
    // The deletions are not lost: the books are still there, and show again.
    const isSent = await finishWaitingDeletes().then(
      () => true,
      () => false,
    )
    const isSignedOut = () => user.value?.uid !== uid
    await waitFor(() => isSignedOut() || !hasUnsavedChanges.value)
    const isSafe = !hasUnsavedChanges.value && !given.hasDraft()
    if (isSignedOut()) stay()
    else if (wanted === 'sign-out' && isKeeping() && !hasUnsavedChanges.value) await signOutHere()
    else if (isSent && isSafe) await leave()
    else step.value = 'asking'
  }

  return {
    signOut: () => prepare('sign-out'),
    loadAgain: () => prepare('reload'),
    isWaiting,
    question,
    leave,
    stay,
    isLeaving,
  }
}
