import { newDraft, toFormValues, type BookDraft } from './bookForm'
import type { StoredBook } from './types'

/**
 * What she wrote and the server refused, as a draft for the book form. Over the book as it is stored now, or as a new
 * book with all that was known about it when it is gone.
 */
export function refusedDraft(
  { book, changes }: { book: StoredBook; changes: Partial<StoredBook> },
  stored: StoredBook | undefined,
  today: string,
): BookDraft {
  const draft = newDraft(stored, today)
  const values = toFormValues(stored ? { ...stored, ...changes } : book)
  return { ...draft, values, lastWhole: { started: values.started, finished: values.finished } }
}
