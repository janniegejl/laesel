// What the server refused after the app had said that it was saved. It is kept in this tab, so that no text is lost.
import { shallowRef, toRaw } from 'vue'
import type { StoredBook } from '../logic/types'

/** One for each user and book. A refused deletion is not here, as the book is on the shelf again. */
export interface RefusedChange {
  /** The user who wrote it. */
  readonly uid: string
  readonly bookId: string
  /** The whole book as she last saw it, with her changes in it. It can be gone from the shelf by now. */
  readonly book: StoredBook
  /** The newest value of each refused field. One she emptied is there as undefined. Of a new book everything. */
  readonly changes: Readonly<Partial<StoredBook>>
}

/** Of all users. Only show a user her own. */
export const allRefused = shallowRef<readonly RefusedChange[]>([])

const without = (fields: object) =>
  Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined)) as unknown as StoredBook

/** Joins it with what was refused before for the same book. */
export function keepRefused({ uid, bookId, book, changes: refused }: RefusedChange) {
  const isSame = (other: RefusedChange) => other.uid === uid && other.bookId === bookId
  // The user's own words for a genre are only allowed together with it.
  const newest = 'customGenre' in refused ? { genre: book.genre, ...refused } : refused
  const changes = { ...allRefused.value.find(isSame)?.changes, ...newest } as Partial<StoredBook>
  const kept = { uid, bookId, book: without({ ...book, ...changes }), changes }
  allRefused.value = [...allRefused.value.filter((other) => !isSame(other)), kept]
}

/** Not if something more has been refused since she saw it. */
export function dropRefused(seen: RefusedChange) {
  allRefused.value = allRefused.value.filter((kept) => kept !== toRaw(seen))
}

/** When the account is gone. */
export function dropRefusedOf(uid: string) {
  allRefused.value = allRefused.value.filter((kept) => kept.uid !== uid)
}
