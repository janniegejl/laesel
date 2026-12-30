import { onScopeDispose, shallowReactive, shallowRef, watch, type ShallowRef } from 'vue'
import { planImport, runImport, type ImportPlan, type ImportProgress, type ImportResult } from '../data/copy'
import { AppError } from '../logic/appError'
import { hasNews } from '../logic/importView'
import { account } from '../texts/account'
import { errors } from '../texts/errors'
import { errorText } from '../texts/errorText'

export type CopyIn =
  /** `error` is empty when nothing went wrong. */
  | { step: 'idle'; error: string }
  | { step: 'reading' }
  | { step: 'plan'; plan: ImportPlan }
  | ({ step: 'importing' } & ImportProgress)
  | { step: 'done'; plan: ImportPlan; result: ImportResult }

/** Far above a copy with thousands of long reviews. Larger files could stop the browser when they are opened. */
const MOST_BYTES = 100_000_000

/**
 * The users who have only a part of a copy, so they are told when they are back. Only that is kept outside the page:
 * the next one to sign in here may see nothing of what was in the file.
 */
const interrupted = shallowReactive(new Set<string>())

const idle = (error = ''): CopyIn => ({ step: 'idle', error })

export interface UseCopyIn {
  state: Readonly<ShallowRef<CopyIn>>
  /** Reads the file and shows what is in it. Saves nothing from it. */
  choose: (file: File) => Promise<void>
  /** She has said yes to the plan. */
  confirm: () => Promise<void>
  close: () => void
}

/** Putting a copy in, from the file to the result. What went wrong is in `state`. */
export function useCopyIn(given: {
  uid: string
  /** Of useToast. The deletion of a book is finished first, or the copy would be compared with a book that goes. */
  clearMessage: () => void
}): UseCopyIn {
  const { uid } = given
  const state = shallowRef<CopyIn>(idle(interrupted.has(uid) ? errors['import-interrupted'] : ''))
  // She can be back before the one that was interrupted has ended.
  watch(
    () => interrupted.has(uid),
    (isHalfDone) => {
      if (isHalfDone && state.value.step === 'idle') state.value = idle(errors['import-interrupted'])
    },
    { flush: 'sync' },
  )
  let isGone = false
  onScopeDispose(() => (isGone = true), true)

  async function choose(file: File) {
    if (['reading', 'importing'].includes(state.value.step)) return
    given.clearMessage()
    if (file.size > MOST_BYTES) {
      state.value = idle(account.copy.tooLargeFile)
      return
    }
    state.value = { step: 'reading' }
    const text = await file.text().catch(() => null)
    if (text === null) {
      state.value = idle(account.copy.fileGone)
      return
    }
    try {
      const plan = await planImport(text)
      // It is all there, so she has nothing to come back for.
      if (!hasNews(plan)) interrupted.delete(uid)
      state.value = { step: 'plan', plan }
    } catch (error) {
      state.value = idle(errorText(error))
    }
  }

  async function confirm() {
    if (state.value.step !== 'plan') return
    const { plan } = state.value
    state.value = { step: 'importing', done: 0, total: 0 }
    try {
      const result = await runImport(plan, (progress) => (state.value = { step: 'importing', ...progress }))
      state.value = { step: 'done', plan, result }
      // Signed out in another tab: she has not seen what did not come along. The same file tells it again.
      if (isGone) interrupted.add(uid)
      else interrupted.delete(uid)
    } catch (error) {
      const isHalfDone = error instanceof AppError && ['import-interrupted', 'signed-out'].includes(error.code)
      if (isHalfDone) interrupted.add(uid)
      state.value = idle(isHalfDone ? errors['import-interrupted'] : errorText(error))
    }
  }

  return { state, choose, confirm, close: () => (state.value = idle()) }
}
