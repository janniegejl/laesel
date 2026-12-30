import { nextTick } from 'vue'
import { useLibrary } from '../data/library'
import type { StoredBook } from '../logic/types'
import { bookForm } from '../texts/bookForm'
import { errorText } from '../texts/errorText'

type Action = () => void

interface Steps {
  /** The book is off the shelf. Close what was open for it. */
  onHidden: Action
  /** She has taken it back, and the book is on the shelf again. */
  onRestored: Action
  /** It can no longer be taken back. */
  onGone?: Action
}

export interface BookDeletion {
  remove: (book: StoredBook, dogEarCount: number, steps: Steps) => Promise<void>
}

/**
 * Deletes a book so that it can be undone while the message is there. It is only deleted in the database when the
 * message is gone, also if she has gone to another page by then.
 */
export function useBookDeletion(given: {
  /** Of useToast, with the longer time for what was deleted. */
  show: (message: string, options?: { undo: Action; whenGone: Action }) => void
}): BookDeletion {
  const { deleteBook, restoreBook, finishDeleting } = useLibrary()
  const tell = (error: unknown) => given.show(errorText(error))

  async function remove({ id, title }: StoredBook, dogEarCount: number, { onHidden, onRestored, onGone }: Steps) {
    try {
      const deleted = await deleteBook(id)
      onHidden()
      // The keyboard is placed on Fortryd only when the book that had it is gone from the page.
      await nextTick()
      given.show(bookForm.messages.deleted(title, dogEarCount), {
        undo: () =>
          void restoreBook(deleted).then(onRestored, (error: unknown) => {
            onGone?.()
            tell(error)
          }),
        whenGone: () => {
          onGone?.()
          void finishDeleting(deleted).catch(tell)
        },
      })
    } catch (error) {
      tell(error)
    }
  }
  return { remove }
}
