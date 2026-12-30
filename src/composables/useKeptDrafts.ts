import { shallowRef, type ShallowRef } from 'vue'
import type { BookDraft } from '../logic/bookForm'

/** What stood in a book form that was closed without being saved. */
export interface KeptDraft {
  /** The user who wrote it. Nobody else may see it. */
  uid: string
  /** The stored book, or undefined for a new one. */
  bookId: string | undefined
  /** The id the new book is to have. */
  newId: string | undefined
  draft: BookDraft
}

/**
 * Only in memory, as nothing may be left on a shared computer. They stay when she is signed out in another tab, and
 * Min bogreol opens the form with them again when the same user is back.
 */
const drafts = shallowRef<readonly KeptDraft[]>([])

const keep = (draft: KeptDraft) => {
  drafts.value = [...drafts.value, draft]
}
/** The form is open again, so it has the text now. */
const drop = (draft: KeptDraft) => {
  drafts.value = drafts.value.filter((other) => other !== draft)
}

/** The account is gone, so nobody can come back for them. */
const dropAllOf = (uid: string) => {
  drafts.value = drafts.value.filter((draft) => draft.uid !== uid)
}

export interface KeptDrafts {
  drafts: Readonly<ShallowRef<readonly KeptDraft[]>>
  keep: (draft: KeptDraft) => void
  drop: (draft: KeptDraft) => void
  dropAllOf: (uid: string) => void
}

export const useKeptDrafts = (): KeptDrafts => ({ drafts, keep, drop, dropAllOf })
