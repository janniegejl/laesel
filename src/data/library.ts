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
  type QuerySnapshot,
  type WriteBatch,
} from 'firebase/firestore'
import { computed, effectScope, reactive, toRaw, shallowRef, watch, type ComputedRef, type ShallowRef } from 'vue'
import { AppError } from '../logic/appError'
import { bookSchema, dogEarSchema, goalsSchema } from '../logic/schemas'
import { readStoredBook, readStoredDogEar, readStoredGoals, storableFields } from '../logic/storedDocuments'
import type { DogEar, Goals, StoredBook } from '../logic/types'
import { useAuth } from './auth'
import { connect } from './firebase'
import {
  allRefused,
  allRefusedDogEars,
  dropOutdated,
  dropRefused,
  dropRefusedDogEar,
  keepRefused,
  keepRefusedDogEar,
  type RefusedChange,
} from './refusedChanges'
import { requireNoDeletion } from './running'

export type { RefusedChange }

type ListName = 'books' | 'dogEars'

/** What the user has to be told. It names the place and never what stands there. */
export type LibraryProblem =
  /**
   * What is shown is not everything. `isWaiting`: nothing has been heard yet, so it can still be on its way over a
   * slow connection. Otherwise there is no connection, or access was refused.
   */
  | { kind: 'not-loaded'; collection: ListName; isWaiting: boolean }
  /** This one does not look like a book or a dog-ear and is left out. */
  | { kind: 'unreadable'; collection: ListName; id: string }
  /**
   * The server refused the last change of this book, so it is as it was before. What she wrote is in refusedChanges.
   * When there is nothing there for the book, it was a deletion, and the book is on the shelf again.
   */
  | { kind: 'not-saved'; collection: ListName | 'settings'; id: string }
  /** The tab holds changes from a user who was signed out before they were saved. */
  | { kind: 'unsent' }

/** One deletion that can be undone. It holds no copy, so an undo can never bring back an old one. */
export interface DeletedBook {
  /** The user it belongs to. */
  readonly uid: string
  readonly bookId: string
}

/** Whose library is open. */
const owner = shallowRef<string>()

/** What the server has with the changes made here on top, by id. Null is one that cannot be read. */
type Items<Item> = ReadonlyMap<string, Item | null>
const allBooks = shallowRef<Items<StoredBook>>(new Map())
const allDogEars = shallowRef<Items<DogEar>>(new Map())
/** Null until she has set one, and while they are on their way. */
const goals = shallowRef<Goals | null>(null)

/** The goals are one document. Without an answer the suggested goal is shown, so nothing waits for them. */
function followGoals(uid: string): () => void {
  try {
    return onSnapshot(
      placeOf(uid, 'settings', 'goals'),
      (snapshot) => {
        goals.value = snapshot.exists() ? (readStoredGoals(snapshot.data())?.item ?? null) : null
      },
      () => {
        goals.value = null
      },
    )
  } catch {
    // The shelf must not be lost because of the goals.
    return () => undefined
  }
}

/** Hidden, and still in the database until the deletion is finished. */
const waitingDeletes = shallowRef<readonly DeletedBook[]>([])
const hiddenBooks = computed(() => new Set(waitingDeletes.value.map(({ bookId }) => bookId)))

const readable = <Item>(items: Items<Item>) => [...items.values()].filter((item) => item !== null)
const books = computed<readonly StoredBook[]>(() =>
  readable(allBooks.value).filter(({ id }) => !hiddenBooks.value.has(id)),
)
const dogEars = computed<readonly DogEar[]>(() =>
  readable(allDogEars.value).filter(({ bookId }) => !hiddenBooks.value.has(bookId)),
)

interface ListState {
  isLoaded: boolean
  /** Known to be without an answer from the server, and not only waiting for it. */
  isUnavailable: boolean
  /** Firestore has told something about the list, if only that it has no answer from the server. */
  isHeard: boolean
  /** Firestore tells nothing more about this list. Only loading the page again helps. */
  hasStopped: boolean
}
const newState = (): ListState => ({ isLoaded: false, isUnavailable: false, isHeard: false, hasStopped: false })
const stopped = (): ListState => ({ isLoaded: false, isUnavailable: true, isHeard: true, hasStopped: true })
const lists = reactive({ books: newState(), dogEars: newState() })

/** One call to change something. It belongs to a user, as the answer can come after another has signed in. */
interface Change {
  uid: string
  /** The id of the book, or of the dog-ear when `list` says so. */
  bookId: string
  list?: ListName | 'settings'
  /** A dog-ear that was written, so its text can be offered to her again. */
  dogEar?: DogEar
  /** What was written, and the whole book with it. Not for a deletion. */
  written?: Pick<RefusedChange, 'book' | 'changes'>
  /** The book was put on the shelf, so nothing in it was written over a refused text. */
  isNew?: true
}
const isMine = ({ uid }: Change) => uid === owner.value
/** Those of a user who is signed out stay here, as Firestore sends them when that user is back. */
const unanswered = shallowRef<readonly Change[]>([])
const refused = shallowRef<readonly Change[]>([])
/** The dog-ears the server refused, so no text is lost. */
const refusedDogEars = computed<readonly DogEar[]>(() =>
  allRefusedDogEars.value.filter(({ uid }) => uid === owner.value).map(({ dogEar }) => dogEar),
)

const loaded = computed(() => lists.books.isLoaded && lists.dogEars.isLoaded)
const hasUnsavedChanges = computed(() => unanswered.value.length > 0)
const hasStopped = computed(() => lists.books.hasStopped || lists.dogEars.hasStopped)
const refusedChanges = computed(() => allRefused.value.filter(({ uid }) => uid === owner.value))
const hasRefusedChanges = computed(() => allRefused.value.length > 0 || allRefusedDogEars.value.length > 0)
const error = computed<readonly LibraryProblem[] | null>(() => {
  const problems: LibraryProblem[] = [
    ...problemsOf('books', allBooks.value),
    ...problemsOf('dogEars', allDogEars.value),
    ...refused.value
      .filter(isMine)
      .map(({ bookId, list = 'books' }) => ({ kind: 'not-saved', collection: list, id: bookId }) as const),
    ...(unanswered.value.every(isMine) ? [] : [{ kind: 'unsent' } as const]),
  ]
  return problems.length > 0 ? problems : null
})

function problemsOf(name: ListName, items: Items<unknown>): LibraryProblem[] {
  const { isUnavailable, isHeard } = lists[name]
  const unreadable = [...items].filter(([, item]) => item === null)
  return [
    ...(isUnavailable ? [{ kind: 'not-loaded', collection: name, isWaiting: !isHeard } as const] : []),
    ...unreadable.map(([id]) => ({ kind: 'unreadable', collection: name, id }) as const),
  ]
}

const placeOf = (uid: string, name: ListName | 'settings', id: string): DocumentReference =>
  doc(connect().database, 'users', uid, name, id)

/** Gives what can be shown of a document. */
type Read<Item> = (data: unknown) => { item: Item } | null

/** Looks only at what has changed. The rest are the same objects as before, so their pages stay as they are. */
function takeOver<Item extends { id: string }>(
  { docs }: QuerySnapshot,
  changed: ReadonlySet<string>,
  read: Read<Item>,
  items: Items<Item>,
): Items<Item> {
  return new Map(
    docs.map((document) => {
      const before = items.get(document.id)
      if (before !== undefined && !changed.has(document.id)) return [document.id, before]
      const item = read(document.data())?.item
      return [document.id, item?.id === document.id ? item : null]
    }),
  )
}

/** Firestore may never call at all, for example when the connection is there and the answer is held back. */
const PATIENCE_MS = 8000
/** When a user comes back with changes that wait, Firestore shows those before it has asked the server. */
const PATIENCE_AFTER_CACHE_MS = 2000

/** Keeps `items` like the list in the database until the function it returns is called. */
function follow<Item extends { id: string }>(
  uid: string,
  name: ListName,
  read: Read<Item>,
  items: { value: Items<Item> },
) {
  const state = lists[name]
  const waitFor = (ms: number) => setTimeout(() => (state.isUnavailable = !state.isLoaded), ms)
  let patience: ReturnType<typeof setTimeout> | undefined
  let isFromCache = false
  const stop = onSnapshot(
    collection(connect().database, 'users', uid, name),
    { includeMetadataChanges: true },
    (snapshot) => {
      state.isHeard = true
      const changed = new Set(snapshot.docChanges().map((change) => change.doc.id))
      // Often it only tells that something is saved. A book added here since then is not in it yet.
      if (changed.size > 0) items.value = takeOver(snapshot, changed, read, items.value)
      // Without a connection Firestore says that the list is empty. Only the server knows.
      if (snapshot.metadata.fromCache) {
        if (isFromCache) return
        isFromCache = true
        clearTimeout(patience)
        patience = waitFor(PATIENCE_AFTER_CACHE_MS)
      } else {
        Object.assign(state, { isLoaded: true, isUnavailable: false })
      }
    },
    // Firestore has given up, for example because access was refused, and does not try again.
    () => {
      clearTimeout(patience)
      Object.assign(state, stopped())
    },
  )
  patience = waitFor(PATIENCE_MS)
  return () => {
    clearTimeout(patience)
    stop()
  }
}

let stopFollowing: (() => void)[] = []

/** Everything of the user before is gone before anything of the new one is asked for. */
function open(uid: string | undefined) {
  owner.value = uid
  allBooks.value = new Map()
  allDogEars.value = new Map()
  goals.value = null
  // The books are still in the database, so they show again when the user is back.
  waitingDeletes.value = []
  Object.assign(lists.books, newState())
  Object.assign(lists.dogEars, newState())
  const stops = stopFollowing
  stopFollowing = []
  try {
    stops.forEach((stop) => stop())
    if (!uid) return
    stopFollowing = [
      follow(uid, 'books', readStoredBook, allBooks),
      follow(uid, 'dogEars', readStoredDogEar, allDogEars),
    ]
    stopFollowing.push(followGoals(uid))
  } catch {
    // Firestore has broken down.
    if (!uid) return
    Object.assign(lists.books, stopped())
    Object.assign(lists.dogEars, stopped())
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

/** Nothing is changed when the answer cannot be shown: a refused change would stay on the shelf as if saved. */
function requireOwner(): string {
  if (!owner.value) throw new AppError('signed-out')
  if (hasStopped.value) throw new AppError('library-stopped')
  return owner.value
}

function requireBook(id: string): StoredBook {
  const book = hiddenBooks.value.has(id) ? undefined : allBooks.value.get(id)
  if (book === null) throw new AppError('book-unreadable')
  if (!book) throw new AppError('book-not-found')
  return book
}

/** Without the fields that are undefined, which the database refuses. */
function toStoredBook(fields: object): StoredBook {
  const filledIn = Object.entries(fields).filter(([, value]) => value !== undefined)
  const { data, error: problem } = bookSchema.safeParse(Object.fromEntries(filledIn))
  // The problem names the fields and never what stands in them.
  if (!data) throw new AppError('invalid-book', problem)
  return data
}

/** Follows a change until the server has answered. */
function track(change: Change, answer: Promise<void>) {
  const isSameBook = ({ uid, bookId }: Change) => uid === change.uid && bookId === change.bookId
  const toldBefore = refused.value.filter(isSameBook)
  const settle = (isRefused: boolean) => {
    unanswered.value = unanswered.value.filter((other) => other !== change)
    // One message for each book. A saved change only takes away what was told before it was made: a
    // change that was waiting together with it can have been refused in the meantime.
    const outdated = isRefused ? refused.value.filter(isSameBook) : toldBefore
    const others = refused.value.filter((other) => !outdated.includes(other))
    refused.value = isRefused ? [...others, change] : others
    if (change.list === 'dogEars') {
      if (!isRefused) dropRefusedDogEar(change.uid, change.bookId)
      else if (change.dogEar) keepRefusedDogEar(change.uid, change.dogEar)
    }
    if (!change.written) return
    const answered = { uid: change.uid, bookId: change.bookId, ...change.written }
    if (isRefused) {
      keepRefused(answered)
    } else if (!change.isNew) {
      dropOutdated(answered)
      // Nothing is left to offer her, and without it the message would say that a deletion was refused.
      const isOver = (other: Change) => isSameBook(other) && other.written !== undefined
      if (!allRefused.value.some(isSameBook)) refused.value = refused.value.filter((other) => !isOver(other))
    }
  }
  unanswered.value = [...unanswered.value, change]
  answer.then(
    () => settle(false),
    () => settle(true),
  )
}

/** Does not wait for the server, which does everything in `write` or nothing. */
function send(change: Change, write: (batch: WriteBatch) => void) {
  try {
    const batch = writeBatch(connect().database)
    write(batch)
    track(change, batch.commit())
  } catch (problem) {
    // Firestore has broken down, so nothing was sent.
    throw new AppError('library-stopped', problem)
  }
}

const showBook = (book: StoredBook) => {
  allBooks.value = new Map(allBooks.value).set(book.id, book)
}

/** Done when the book is on the shelf here, not when the server has it. Refuses an id that is on the shelf. */
async function addBook(book: StoredBook): Promise<void> {
  requireNoDeletion()
  const uid = requireOwner()
  const added = toStoredBook(book)
  if (allBooks.value.has(added.id)) throw new AppError('invalid-book')
  send({ uid, bookId: added.id, written: { book: added, changes: added }, isNew: true }, (batch) =>
    batch.set(placeOf(uid, 'books', added.id), added),
  )
  showBook(added)
  return Promise.resolve()
}

/**
 * Done when the change shows here, not when the server has it. Writes only the fields in `changes`, so
 * give only those the user has changed. A field that is undefined is removed.
 */
async function updateBook(id: string, changes: Partial<StoredBook>): Promise<void> {
  requireNoDeletion()
  const uid = requireOwner()
  const book = requireBook(id)
  // The user's own words for a genre only belong to "other".
  const leavesOther = 'genre' in changes && changes.genre !== 'other'
  const fields = leavesOther ? { customGenre: undefined, ...changes } : changes
  // What a newer version has made longer than this one may write stays as it is, and is shown.
  const others = Object.fromEntries(Object.entries(book).filter(([name]) => !Object.hasOwn(fields, name)))
  const updated = { ...others, ...toStoredBook({ ...storableFields(book), ...fields }) }
  if (updated.id !== id) throw new AppError('invalid-book')
  const written = Object.entries<unknown>(fields).map(([name, value]) => [
    name,
    value === undefined ? deleteField() : value,
  ])
  if (written.length === 0) return
  send({ uid, bookId: id, written: { book: updated, changes: fields } }, (batch) =>
    batch.update(placeOf(uid, 'books', id), Object.fromEntries(written)),
  )
  showBook(updated)
  return Promise.resolve()
}

/**
 * Only hides the book and its dog-ears here. Nothing is sent before finishDeleting, so if the tab is closed
 * or the user changes first, the book is still there. Other books keep the id in companionIds, as in the
 * old app: it shows nothing, and is right again after restoreBook.
 */
async function deleteBook(id: string): Promise<DeletedBook> {
  requireNoDeletion()
  const uid = requireOwner()
  requireBook(id)
  // Otherwise dog-ears that have not arrived would be left behind.
  if (!loaded.value) throw new AppError('offline')
  const deleted = { uid, bookId: id }
  waitingDeletes.value = [...waitingDeletes.value, deleted]
  return Promise.resolve(deleted)
}

const stopWaitingFor = (deleted: DeletedBook) => {
  waitingDeletes.value = waitingDeletes.value.filter((other) => other !== deleted)
}

/**
 * Shows the book and its dog-ears again as they are now. Writes nothing. Throws when it is too late. Also allowed
 * while the account is being deleted: if that stops, a book she took back must not still be waiting.
 */
async function restoreBook(deleted: DeletedBook): Promise<void> {
  if (deleted.uid !== owner.value) throw new AppError('signed-out')
  stopWaitingFor(toRaw(deleted))
  requireBook(deleted.bookId)
  return Promise.resolve()
}

/**
 * Deletes the book for good, with the dog-ears it has now. Call it when the user can no longer undo. Done
 * when it is on its way, not when the server has done it. Does nothing if it was undone or finished before. Also
 * allowed while the account is being deleted: that finishes them all itself before it deletes anything.
 */
async function finishDeleting(given: DeletedBook): Promise<void> {
  // The same object, not only the same book: it can have been restored and deleted again since.
  const deleted = toRaw(given)
  if (!waitingDeletes.value.includes(deleted)) return
  const { uid, bookId } = deleted
  const isOfBook = (dogEar: DogEar | null) => dogEar?.bookId === bookId
  try {
    requireOwner()
    const itsDogEars = readable(allDogEars.value).filter(isOfBook)
    send(deleted, (batch) => {
      batch.delete(placeOf(uid, 'books', bookId))
      itsDogEars.forEach(({ id }) => batch.delete(placeOf(uid, 'dogEars', id)))
    })
    allBooks.value = new Map([...allBooks.value].filter(([id]) => id !== bookId))
    allDogEars.value = new Map([...allDogEars.value].filter(([, dogEar]) => !isOfBook(dogEar)))
  } finally {
    // If it could not be sent, the book is still there and has to show.
    stopWaitingFor(deleted)
  }
  return Promise.resolve()
}

function toStoredDogEar(fields: object): DogEar {
  const filledIn = Object.entries(fields).filter(([, value]) => value !== undefined)
  const { data, error: problem } = dogEarSchema.safeParse(Object.fromEntries(filledIn))
  if (!data) throw new AppError('invalid-dog-ear', problem)
  return data
}

const showDogEar = (dogEar: DogEar) => {
  allDogEars.value = new Map(allDogEars.value).set(dogEar.id, dogEar)
}

/**
 * Saves a new dog-ear, or what is changed in one. Done when it shows here, not when the server has it. Also puts back
 * one that she deleted and then took back. `startedFrom` is the one she changed: only what differs from it is sent,
 * so a newer text from another device survives.
 */
async function saveDogEar(dogEar: DogEar, startedFrom?: DogEar): Promise<void> {
  requireNoDeletion()
  const uid = requireOwner()
  const saved = toStoredDogEar(dogEar)
  requireBook(saved.bookId)
  const current = allDogEars.value.get(saved.id)
  const before: Record<string, unknown> | undefined = current ? { ...(startedFrom ?? current) } : undefined
  const after: Record<string, unknown> = { ...saved }
  // An emptied field is removed. Not set: what a newer version has added stays.
  const changed = [...new Set([...Object.keys(before ?? {}), ...Object.keys(after)])].filter(
    (name) => before?.[name] !== after[name],
  )
  if (before && changed.length === 0) return Promise.resolve()
  send({ uid, bookId: saved.id, list: 'dogEars', dogEar: saved }, (batch) => {
    const place = placeOf(uid, 'dogEars', saved.id)
    if (!before) return batch.set(place, saved)
    batch.update(place, Object.fromEntries(changed.map((name) => [name, after[name] ?? deleteField()])))
  })
  // What shows here is what she saved, over what is there that the form does not know.
  showDogEar(before ? { ...current, ...saved } : saved)
  return Promise.resolve()
}

async function deleteDogEar(id: string): Promise<void> {
  requireNoDeletion()
  const uid = requireOwner()
  send({ uid, bookId: id, list: 'dogEars' }, (batch) => batch.delete(placeOf(uid, 'dogEars', id)))
  allDogEars.value = new Map([...allDogEars.value].filter(([other]) => other !== id))
  return Promise.resolve()
}

/** For a sign-out the user has chosen. Look at hasUnsavedChanges afterwards, as after any other change. */
async function finishWaitingDeletes(): Promise<void> {
  await Promise.all(waitingDeletes.value.map(finishDeleting))
}

/** Sets the goal of one year. The goals of the other years are left as they are. */
async function saveGoal(year: number, count: number): Promise<void> {
  requireNoDeletion()
  const uid = requireOwner()
  const { data, error: problem } = goalsSchema.safeParse({ goalsByYear: { [String(year)]: count } })
  if (!data) throw new AppError('invalid-goal', problem)
  send({ uid, bookId: 'goals', list: 'settings' }, (batch) =>
    batch.set(placeOf(uid, 'settings', 'goals'), data, { merge: true }),
  )
  goals.value = { ...goals.value, goalsByYear: { ...goals.value?.goalsByYear, ...data.goalsByYear } }
  return Promise.resolve()
}

/** She has let go of a refused dog-ear. */
function forgetRefusedDogEar(id: string) {
  const uid = requireOwner()
  dropRefusedDogEar(uid, id)
  refused.value = refused.value.filter((change) => change.uid !== uid || change.bookId !== id)
}

/** She has taken what was refused, or let it go. Does nothing when something more was refused after she saw it. */
function forgetRefused(seen: RefusedChange) {
  dropRefused(seen)
  const isKept = allRefused.value.some(({ uid, bookId }) => uid === seen.uid && bookId === seen.bookId)
  if (!isKept) refused.value = refused.value.filter(({ uid, bookId }) => uid !== seen.uid || bookId !== seen.bookId)
}

/** The books that are hidden here and that the server still has. */
export const booksWaitingToBeDeleted = (): ReadonlySet<string> => hiddenBooks.value

export interface UseLibrary {
  books: ComputedRef<readonly StoredBook[]>
  dogEars: ComputedRef<readonly DogEar[]>
  goals: Readonly<ShallowRef<Goals | null>>
  saveGoal: (year: number, count: number) => Promise<void>
  /** What she wrote on a dog-ear and the server refused. */
  refusedDogEars: ComputedRef<readonly DogEar[]>
  saveDogEar: (dogEar: DogEar, startedFrom?: DogEar) => Promise<void>
  deleteDogEar: (id: string) => Promise<void>
  forgetRefusedDogEar: (id: string) => void
  /** True when the server has sent everything. An empty shelf is only empty when this is true. */
  loaded: ComputedRef<boolean>
  /** Null when there is nothing to tell. src/texts/errors.ts has a text for each kind. */
  error: ComputedRef<readonly LibraryProblem[] | null>
  /**
   * Something is only in this tab, and is lost if the tab is closed. It can belong to a user who is signed
   * out. A book that is hidden and not yet deleted does not count.
   */
  hasUnsavedChanges: ComputedRef<boolean>
  /** What the user who is signed in wrote and the server refused later. It is there until forgetRefused. */
  refusedChanges: ComputedRef<readonly RefusedChange[]>
  /** There is something refused in this tab, whoever wrote it. It is lost if the tab is closed or loaded again. */
  hasRefusedChanges: ComputedRef<boolean>
  forgetRefused: (seen: RefusedChange) => void
  /** Nothing can be changed before the page is loaded again. */
  hasStopped: ComputedRef<boolean>
  addBook: (book: StoredBook) => Promise<void>
  updateBook: (id: string, changes: Partial<StoredBook>) => Promise<void>
  deleteBook: (id: string) => Promise<DeletedBook>
  restoreBook: (deleted: DeletedBook) => Promise<void>
  finishDeleting: (deleted: DeletedBook) => Promise<void>
  finishWaitingDeletes: () => Promise<void>
}

export function useLibrary(): UseLibrary {
  start()
  return {
    books,
    dogEars,
    refusedDogEars,
    goals,
    saveGoal,
    saveDogEar,
    deleteDogEar,
    forgetRefusedDogEar,
    loaded,
    error,
    hasUnsavedChanges,
    refusedChanges,
    hasRefusedChanges,
    forgetRefused,
    hasStopped,
    addBook,
    updateBook,
    deleteBook,
    restoreBook,
    finishDeleting,
    finishWaitingDeletes,
  }
}
