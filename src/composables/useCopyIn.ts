import { onScopeDispose, shallowRef, type ComputedRef, type ShallowRef } from 'vue'
import { planImport, runImport, type ImportPlan, type ImportProgress, type ImportResult } from '../data/copy'
import { halfCopiesOf } from '../data/halfCopies'
import { AppError } from '../logic/appError'
import { hasNews } from '../logic/importView'
import { account } from '../texts/account'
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

const idle = (error = ''): CopyIn => ({ step: 'idle', error })

export interface UseCopyIn {
  state: Readonly<ShallowRef<CopyIn>>
  /** Reads the file and shows what is in it. Saves nothing from it. */
  choose: (file: File) => Promise<void>
  /** She has said yes to the plan. */
  confirm: () => Promise<void>
  close: () => void
  /** The days of the copies that may be only half in, as she has not seen them come in. */
  halfIn: ComputedRef<readonly string[]>
  /** She does not need the rest of that copy. */
  accept: (day: string) => void
  /** For when the account is gone. */
  forget: () => void
}

/** Putting a copy in, from the file to the result. What went wrong is in `state`. */
export function useCopyIn(given: {
  uid: string
  /** Of useToast. The deletion of a book is finished first, or the copy would be compared with a book that goes. */
  clearMessage: () => void
}): UseCopyIn {
  const { uid } = given
  const state = shallowRef<CopyIn>(idle())
  const half = halfCopiesOf(uid)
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
      if (!hasNews(plan)) half.remove(plan.savedOn)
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
      const result = await runImport(plan, (progress) => {
        // From before the first record is sent: the tab can be closed at any time.
        half.add(plan.savedOn)
        state.value = { step: 'importing', ...progress }
      })
      // Signed out in another tab, she has not seen what did not come along. The same file tells it again.
      if (isGone) half.add(plan.savedOn)
      else if (result.refused.length === 0) half.remove(plan.savedOn)
      state.value = { step: 'done', plan, result }
    } catch (error) {
      const isHalfIn = error instanceof AppError && ['import-interrupted', 'signed-out'].includes(error.code)
      if (isHalfIn) half.add(plan.savedOn)
      // The reminder says it then.
      state.value = idle(isHalfIn ? '' : errorText(error))
    }
  }

  return {
    state,
    choose,
    confirm,
    close: () => (state.value = idle()),
    halfIn: half.days,
    accept: half.remove,
    forget: half.forget,
  }
}
