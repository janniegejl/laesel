// The books and dog-ears of the user who is signed in. They follow the database by themselves.
//
// A change is shown at once and sent to the server afterwards. Firebase only answers when the server has it,
// which can take hours without a connection, so no function here waits for that. hasUnsavedChanges is
// true meanwhile, and a change that the server refuses ends in `error`.
import {
  collection,
  deleteField,
  doc,
  onSnapshot,
  writeBatch,
  type DocumentReference,
  type WriteBatch,
} from 'firebase/firestore'
import {
  computed,
  effectScope,
  reactive,
  shallowReadonly,
  shallowRef,
  watch,
  type ComputedRef,
  type ShallowRef,
} from 'vue'
import type { z } from 'zod'
import { AppError } from '../logic/appError'
import { bookSchema, dogEarSchema } from '../logic/schemas'
import type { DogEar, StoredBook } from '../logic/types'
import { useAuth } from './auth'
import { connect } from './firebase'

type ListName = 'books' | 'dogEars'

/** What the user has to be told. It names the place and never what stands there. */
export type LibraryProblem =
  /** There is no connection, or access was refused. What is shown is not everything. */
  | { kind: 'not-loaded'; collection: ListName }
  /** This one does not look like a book or a dog-ear and is left out. */
  | { kind: 'unreadable'; collection: ListName; id: string }
  /** The server refused the last change of this book, so it is as it was before. */
  | { kind: 'not-saved'; collection: ListName; id: string }

/** What deleteBook removed, for restoreBook. */
export interface DeletedBook {
  /** The user it belongs to. */
  uid: string
  book: StoredBook
  dogEars: readonly DogEar[]
}

/** Whose library is open. */
const owner = shallowRef<string>()
const books = shallowRef<readonly StoredBook[]>([])
const dogEars = shallowRef<readonly DogEar[]>([])

interface ListState {
  isLoaded: boolean
  /** Known to be without an answer from the server, and not only waiting for it. */
  isUnavailable: boolean
  hasPendingWrites: boolean
  unreadable: string[]
}
const newState = (): ListState => ({
  isLoaded: false,
  isUnavailable: false,
  hasPendingWrites: false,
  unreadable: [],
})
const lists = reactive({ books: newState(), dogEars: newState() })

/** One call to change something. It belongs to a user, as the answer can come after another has signed in. */
interface Change {
  uid: string
  bookId: string
}
const unanswered = shallowRef<readonly Change[]>([])
const refused = shallowRef<readonly Change[]>([])

const isMine = ({ uid }: Change) => uid === owner.value
const loaded = computed(() => lists.books.isLoaded && lists.dogEars.isLoaded)
// Firestore's own answer leaves out books that are deleted, and ours those from before signing out and in.
const hasUnsavedChanges = computed(
  () => lists.books.hasPendingWrites || lists.dogEars.hasPendingWrites || unanswered.value.some(isMine),
)
const error = computed<readonly LibraryProblem[] | null>(() => {
  const problems = [
    ...problemsOf('books'),
    ...problemsOf('dogEars'),
    ...refused.value
      .filter(isMine)
      .map(({ bookId }) => ({ kind: 'not-saved', collection: 'books', id: bookId }) as const),
  ]
  return problems.length > 0 ? problems : null
})

function problemsOf(name: ListName): LibraryProblem[] {
  const { isUnavailable, unreadable } = lists[name]
  return [
    ...(isUnavailable ? [{ kind: 'not-loaded', collection: name } as const] : []),
    ...unreadable.map((id) => ({ kind: 'unreadable', collection: name, id }) as const),
  ]
}

const placeOf = (uid: string, name: ListName, id: string): DocumentReference =>
  doc(connect().database, 'users', uid, name, id)

/** Keeps `items` like the list in the database until the function it returns is called. */
function follow<Item extends { id: string }>(
  uid: string,
  name: ListName,
  schema: z.ZodType<Item>,
  items: ShallowRef<readonly Item[]>,
) {
  const state = lists[name]
  return onSnapshot(
    collection(connect().database, 'users', uid, name),
    { includeMetadataChanges: true },
    ({ docs, metadata }) => {
      const found = docs.map((document) => {
        const { data: item } = schema.safeParse(document.data())
        return { id: document.id, item: item?.id === document.id ? item : undefined }
      })
      items.value = found.flatMap(({ item }) => item ?? [])
      state.unreadable = found.filter(({ item }) => !item).map(({ id }) => id)
      state.hasPendingWrites = metadata.hasPendingWrites
      // Without a connection Firestore says that the list is empty. Only the server knows.
      if (!metadata.fromCache) state.isLoaded = true
      state.isUnavailable = !state.isLoaded
    },
    // Firestore has given up, for example because access was refused, and does not try again.
    () => Object.assign(state, { isLoaded: false, isUnavailable: true }),
  )
}

let stopFollowing: (() => void)[] = []

/** Everything of the user before is gone before anything of the new one is asked for. */
function open(uid: string | undefined) {
  owner.value = uid
  books.value = []
  dogEars.value = []
  Object.assign(lists.books, newState())
  Object.assign(lists.dogEars, newState())
  const stops = stopFollowing
  stopFollowing = []
  try {
    stops.forEach((stop) => stop())
    if (!uid) return
    stopFollowing = [follow(uid, 'books', bookSchema, books), follow(uid, 'dogEars', dogEarSchema, dogEars)]
  } catch {
    // Firestore has broken down, and only loading the page again helps.
    lists.books.isUnavailable = lists.dogEars.isUnavailable = uid !== undefined
  }
}

let isStarted = false

function start() {
  if (isStarted) return
  isStarted = true
  const { user } = useAuth()
  // On its own, so it goes on when the page that asked first is closed. Sync, so no page is ever drawn
  // with a new user and the books of the one before.
  effectScope(true).run(() => watch(() => user.value?.uid, open, { immediate: true, flush: 'sync' }))
}

function requireOwner(): string {
  if (!owner.value) throw new AppError('signed-out')
  return owner.value
}

function requireBook(id: string): StoredBook {
  const book = books.value.find((found) => found.id === id)
  if (!book) throw new AppError('book-not-found')
  return book
}

/** Without the fields that are undefined, which the database refuses. */
function toStoredBook(fields: object): StoredBook {
  const filledIn = Object.entries(fields).filter(([, value]) => value !== undefined)
  const { data, error: problem } = bookSchema.safeParse(Object.fromEntries(filledIn))
  if (!data) throw new AppError('invalid-book', problem)
  return data
}

interface Steps {
  /** What the server is asked to do. It does all of it or nothing. */
  write: (batch: WriteBatch) => void
  /** The same on the shelf here. */
  show: () => void
}

/** All in one go, so neither another change nor another user can come in between. */
async function begin(change: Change, { write, show }: Steps): Promise<void> {
  const batch = writeBatch(connect().database)
  write(batch)
  const isSameBook = ({ uid, bookId }: Change) => uid === change.uid && bookId === change.bookId
  const toldBefore = refused.value.filter(isSameBook)
  const settle = (isRefused: boolean) => {
    unanswered.value = unanswered.value.filter((other) => other !== change)
    // One message for each book. A saved change only takes away what was told before it was made: a
    // change that was waiting together with it can have been refused in the meantime.
    const outdated = isRefused ? refused.value.filter(isSameBook) : toldBefore
    const others = refused.value.filter((other) => !outdated.includes(other))
    refused.value = isRefused ? [...others, change] : others
  }
  const answer = batch.commit()
  unanswered.value = [...unanswered.value, change]
  show()
  answer.then(
    () => settle(false),
    () => settle(true),
  )
  return Promise.resolve()
}

/** Does not wait for the server. Fails only when Firestore has broken down, and then nothing was sent. */
const send = (change: Change, steps: Steps) =>
  begin(change, steps).catch((problem: unknown) => {
    throw new AppError('unknown', problem)
  })

/** Done when the book is on the shelf here, not when the server has it. Refuses an id that is on the shelf. */
async function addBook(book: StoredBook): Promise<void> {
  const uid = requireOwner()
  const added = toStoredBook(book)
  const isTaken = books.value.some(({ id }) => id === added.id) || lists.books.unreadable.includes(added.id)
  if (isTaken) throw new AppError('invalid-book')
  await send(
    { uid, bookId: added.id },
    {
      write: (batch) => batch.set(placeOf(uid, 'books', added.id), added),
      show: () => {
        books.value = [...books.value, added]
      },
    },
  )
}

/**
 * Done when the change shows here, not when the server has it. Writes only the fields in `changes`, so
 * give only those the user has changed. A field that is undefined is removed.
 */
async function updateBook(id: string, changes: Partial<StoredBook>): Promise<void> {
  const uid = requireOwner()
  const book = requireBook(id)
  // The user's own words for a genre only belong to "other".
  const leavesOther = 'genre' in changes && changes.genre !== 'other'
  const fields = leavesOther ? { customGenre: undefined, ...changes } : changes
  const updated = toStoredBook({ ...book, ...fields })
  if (updated.id !== id) throw new AppError('invalid-book')
  const written = Object.entries<unknown>(fields).map(([name, value]) => [
    name,
    value === undefined ? deleteField() : value,
  ])
  if (written.length === 0) return
  await send(
    { uid, bookId: id },
    {
      write: (batch) => batch.update(placeOf(uid, 'books', id), Object.fromEntries(written)),
      show: () => {
        books.value = books.value.map((other) => (other.id === id ? updated : other))
      },
    },
  )
}

/**
 * Done when the book and its dog-ears are gone here, not when the server has removed them. Other books
 * keep the id in companionIds, as in the old app: it shows nothing, and is right again after restoreBook.
 */
async function deleteBook(id: string): Promise<DeletedBook> {
  const uid = requireOwner()
  // Otherwise dog-ears that have not arrived would be left behind.
  if (!loaded.value) throw new AppError('offline')
  const deleted = { uid, book: requireBook(id), dogEars: dogEars.value.filter(({ bookId }) => bookId === id) }
  await send(
    { uid, bookId: id },
    {
      write: (batch) => {
        batch.delete(placeOf(uid, 'books', id))
        deleted.dogEars.forEach((dogEar) => batch.delete(placeOf(uid, 'dogEars', dogEar.id)))
      },
      show: () => {
        books.value = books.value.filter((book) => book.id !== id)
        dogEars.value = dogEars.value.filter(({ bookId }) => bookId !== id)
      },
    },
  )
  return deleted
}

/** Done when the book and its dog-ears show here again. Does nothing when the book is there already. */
async function restoreBook({ uid, book, dogEars: itsDogEars }: DeletedBook): Promise<void> {
  if (uid !== requireOwner()) throw new AppError('signed-out')
  if (books.value.some(({ id }) => id === book.id)) return
  await send(
    { uid, bookId: book.id },
    {
      write: (batch) => {
        batch.set(placeOf(uid, 'books', book.id), book)
        itsDogEars.forEach((dogEar) => batch.set(placeOf(uid, 'dogEars', dogEar.id), dogEar))
      },
      show: () => {
        books.value = [...books.value, book]
        dogEars.value = [...dogEars.value, ...itsDogEars]
      },
    },
  )
}

export interface UseLibrary {
  books: Readonly<ShallowRef<readonly StoredBook[]>>
  dogEars: Readonly<ShallowRef<readonly DogEar[]>>
  /** True when the server has sent everything. An empty shelf is only empty when this is true. */
  loaded: ComputedRef<boolean>
  /** Null when there is nothing to tell. src/texts/errors.ts has a text for each kind. */
  error: ComputedRef<readonly LibraryProblem[] | null>
  /** Something is only in this tab. It is lost if the tab is closed. */
  hasUnsavedChanges: ComputedRef<boolean>
  addBook: (book: StoredBook) => Promise<void>
  updateBook: (id: string, changes: Partial<StoredBook>) => Promise<void>
  deleteBook: (id: string) => Promise<DeletedBook>
  restoreBook: (deleted: DeletedBook) => Promise<void>
}

export function useLibrary(): UseLibrary {
  start()
  return {
    books: shallowReadonly(books),
    dogEars: shallowReadonly(dogEars),
    loaded,
    error,
    hasUnsavedChanges,
    addBook,
    updateBook,
    deleteBook,
    restoreBook,
  }
}
