import { computed, type ComputedRef } from 'vue'
import { useLibrary, type RefusedChange } from '../data/library'
import type { BookDraft } from '../logic/bookForm'
import { toDateText } from '../logic/dates'
import { refusedDraft } from '../logic/refusedDraft'
import { refused as texts } from '../texts/refused'

export interface UseRefusedChanges {
  /** One for each of her books. */
  notices: ComputedRef<{ change: RefusedChange; text: string }[]>
  /** Min bogreol opens the form with it. */
  take: (change: RefusedChange) => void
  letGo: (change: RefusedChange) => void
}

/** What she wrote and the server refused, after the app had said that it was saved. */
export function useRefusedChanges(given: {
  /** Of useKeptDrafts. */
  keep: (draft: { uid: string; bookId: string | undefined; newId: string | undefined; draft: BookDraft }) => void
}): UseRefusedChanges {
  const { books, loaded, hasStopped, refusedChanges, forgetRefused } = useLibrary()
  const storedOf = ({ bookId }: RefusedChange) => books.value.find(({ id }) => id === bookId)

  function textOf(change: RefusedChange): string {
    const { title } = change.book
    if (hasStopped.value) return texts.stopped(title)
    return storedOf(change) ? texts.again(title) : texts.gone(title)
  }
  const notices = computed(() =>
    refusedChanges.value
      // Until the books have come, nobody knows whether this one is gone.
      .filter((change) => loaded.value || hasStopped.value || storedOf(change) !== undefined)
      .map((change) => ({ change, text: textOf(change) })),
  )

  function take(change: RefusedChange) {
    const stored = storedOf(change)
    given.keep({
      uid: change.uid,
      bookId: stored?.id,
      // The form gives a new book its id. That of a deleted book must not come back.
      newId: undefined,
      draft: refusedDraft(change, stored, toDateText(new Date())),
    })
    // Not before it is kept.
    forgetRefused(change)
  }
  return {
    notices,
    take,
    letGo: forgetRefused,
  }
}
