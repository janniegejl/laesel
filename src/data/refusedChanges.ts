// What the server refused after the app had said that it was saved. It is kept in this tab, so that no text is lost.
import { shallowRef, toRaw } from 'vue'
import type { DogEar, StoredBook } from '../logic/types'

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

/**
 * She has saved something newer in these fields, so the old text must not be offered over it. Firestore answers the
 * changes of a user in the order they were made, so all that has been refused by now is older.
 */
export function dropOutdated({ uid, bookId, changes: saved }: Pick<RefusedChange, 'uid' | 'bookId' | 'changes'>) {
  allRefused.value = allRefused.value.flatMap((kept) => {
    if (kept.uid !== uid || kept.bookId !== bookId) return [kept]
    // The user's own words for a genre mean nothing without it, so the two go together.
    const isOutdated = ([name]: [string, unknown]) =>
      Object.hasOwn(saved, name) ||
      (name === 'genre' && 'customGenre' in saved) ||
      (name === 'customGenre' && 'genre' in saved)
    const fields = Object.entries<unknown>(kept.changes)
    const changes: Partial<StoredBook> = Object.fromEntries(fields.filter((field) => !isOutdated(field)))
    if (Object.keys(changes).length === 0) return []
    return [{ ...kept, changes, book: without({ ...kept.book, ...saved }) }]
  })
}

/** Not if something more has been refused since she saw it. */
export function dropRefused(seen: RefusedChange) {
  allRefused.value = allRefused.value.filter((kept) => kept !== toRaw(seen))
}

/** A dog-ear the server refused. Of all users too, and one for each user and dog-ear. */
export const allRefusedDogEars = shallowRef<readonly { readonly uid: string; readonly dogEar: DogEar }[]>([])

export function dropRefusedDogEar(uid: string, id: string) {
  allRefusedDogEars.value = allRefusedDogEars.value.filter((kept) => kept.uid !== uid || kept.dogEar.id !== id)
}

export function keepRefusedDogEar(uid: string, dogEar: DogEar) {
  dropRefusedDogEar(uid, dogEar.id)
  allRefusedDogEars.value = [...allRefusedDogEars.value, { uid, dogEar }]
}

/** When the account is gone. */
export function dropRefusedOf(uid: string) {
  allRefused.value = allRefused.value.filter((kept) => kept.uid !== uid)
  allRefusedDogEars.value = allRefusedDogEars.value.filter((kept) => kept.uid !== uid)
}
