// Reading a book again: what it was read as is kept in the list, and it begins from the first page.
import type { StoredBook } from './types'

/** The changes, and what takes them back. The current reading is only ever moved, never written over. */
export function readAgain(book: StoredBook, today: string) {
  const { status, started, finished, currentPage, previousReads } = book
  return {
    changes: {
      status: 'reading' as const,
      started: today,
      finished: undefined,
      currentPage: 0,
      previousReads: [...(previousReads ?? []), { started: started ?? '', finished: finished ?? '' }],
    },
    before: { status, started, finished, currentPage, previousReads },
  }
}
