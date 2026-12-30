import { ref, shallowRef, type Ref, type ShallowRef } from 'vue'
import { exportCopy } from '../data/copy'
import { TooMuchUnreadableError } from '../logic/backup'
import { copy } from '../texts/copy'
import { errorText } from '../texts/errorText'

export interface CopyOutOutcome {
  message: string
  /** What she has to know besides. Can be empty. */
  details: string
  isError: boolean
}

/** The browser can refuse, for example in a private window. Then the day is only remembered until the page is closed. */
function attempt<Result>(work: () => Result): Result | undefined {
  try {
    return work()
  } catch {
    return undefined
  }
}

export interface UseCopyOut {
  save: () => Promise<void>
  isSaving: Readonly<Ref<boolean>>
  outcome: Readonly<ShallowRef<CopyOutOutcome | null>>
  /** The day a copy was last saved in this browser, or empty. */
  savedOn: Readonly<Ref<string>>
  /** For when the account is gone. */
  forget: () => void
}

/** Saving everything in a file. */
export function useCopyOut(given: {
  uid: string
  download: (filename: string, html: string) => void
  /** YYYY-MM-DD. */
  today: () => string
}): UseCopyOut {
  // For each user: someone else in this browser must not believe that they have a copy.
  const key = `copy-saved-${given.uid}`
  const savedOn = ref(attempt(() => localStorage.getItem(key)) ?? '')
  const isSaving = ref(false)
  const outcome = shallowRef<CopyOutOutcome | null>(null)

  async function save() {
    if (isSaving.value) return
    isSaving.value = true
    outcome.value = null
    try {
      const { filename, html, unreadable } = await exportCopy()
      given.download(filename, html)
      savedOn.value = given.today()
      attempt(() => localStorage.setItem(key, savedOn.value))
      const details = unreadable > 0 ? copy.unreadable(unreadable) : ''
      outcome.value = { message: copy.exported, details, isError: false }
    } catch (error) {
      const details = error instanceof TooMuchUnreadableError ? copy.tooMuchUnreadable(error.count) : ''
      outcome.value = { message: errorText(error), details, isError: true }
    } finally {
      isSaving.value = false
    }
  }

  const forget = () => attempt(() => localStorage.removeItem(key))
  return { save, isSaving, outcome, savedOn, forget }
}
