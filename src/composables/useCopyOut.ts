import { ref, shallowRef, type Ref, type ShallowRef } from 'vue'
import { readStored, store } from '../data/browserStorage'
import { exportCopy } from '../data/copy'
import { TooMuchUnreadableError } from '../logic/backup'
import { copy } from '../texts/copy'
import { errorText } from '../texts/errorText'

/** Long enough for the browser to have taken the file, also a large one. */
const MS_BEFORE_FORGOTTEN = 60_000
export function downloadFile(filename: string, html: string) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }))
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), MS_BEFORE_FORGOTTEN)
}

export interface CopyOutOutcome {
  message: string
  /** What she has to know besides. Can be empty. */
  details: string
  isError: boolean
}

export interface UseCopyOut {
  save: () => Promise<void>
  isSaving: Readonly<Ref<boolean>>
  outcome: Readonly<ShallowRef<CopyOutOutcome | null>>
  /** The day a copy was last made in this browser, or empty. Nobody knows whether the file was kept. */
  savedOn: Readonly<Ref<string>>
  /** For when the account is gone. */
  forget: () => void
}

/** Giving everything to the browser in a file. A browser never tells what became of it. */
export function useCopyOut(given: {
  uid: string
  download: (filename: string, html: string) => void
  /** YYYY-MM-DD. */
  today: () => string
}): UseCopyOut {
  // For each user: someone else in this browser must not believe that they have a copy.
  const key = `copy-saved-${given.uid}`
  const savedOn = ref(readStored(key) ?? '')
  const isSaving = ref(false)
  const outcome = shallowRef<CopyOutOutcome | null>(null)

  async function save() {
    if (isSaving.value) return
    isSaving.value = true
    outcome.value = null
    try {
      const { filename, html, unreadable, waitingToBeDeleted } = await exportCopy()
      given.download(filename, html)
      savedOn.value = given.today()
      store(key, savedOn.value)
      const details = [
        unreadable > 0 && copy.unreadable(unreadable),
        waitingToBeDeleted > 0 && copy.waitingToBeDeleted(waitingToBeDeleted),
      ]
        .filter(Boolean)
        .join(' ')
      outcome.value = { message: copy.sent(filename), details, isError: false }
    } catch (error) {
      const details = error instanceof TooMuchUnreadableError ? copy.tooMuchUnreadable(error.count) : ''
      outcome.value = { message: errorText(error), details, isError: true }
    } finally {
      isSaving.value = false
    }
  }

  const forget = () => {
    store(key, null)
  }
  return { save, isSaving, outcome, savedOn, forget }
}
