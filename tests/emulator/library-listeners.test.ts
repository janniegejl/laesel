import { disableNetwork, enableNetwork } from 'firebase/firestore'
import type * as Firestore from 'firebase/firestore'
import { afterAll, afterEach, expect, it, vi } from 'vitest'
import { EMULATOR_PORTS } from '../../src/data/firebase'
import { useLibrary } from '../../src/data/library'
import type { DogEar, StoredBook } from '../../src/logic/types'
import { rules } from '../rules/database'
import { closeClients, connect, eventually, onServer, rejectsWith, signUpNew, writeUnchecked } from './clients'

/** While it is there, the answers about one of the lists stay in it, as over a slow connection. */
let held: (() => void)[] | undefined
let heldList = 'dogEars'
function release() {
  const answers = held ?? []
  held = undefined
  answers.forEach((answer) => {
    answer()
  })
}

vi.mock('firebase/firestore', async (load) => {
  const original = await load<typeof Firestore>()
  type Follow = (
    place: Firestore.CollectionReference,
    options: Firestore.SnapshotListenOptions,
    onNext: (snapshot: Firestore.QuerySnapshot) => void,
    onError: (error: Firestore.FirestoreError) => void,
  ) => Firestore.Unsubscribe
  const follow: Follow = original.onSnapshot
  const onSnapshot: Follow = (place, options, onNext, onError) => {
    const answer = (snapshot: Firestore.QuerySnapshot) => {
      if (held && place.id === heldList) held.push(() => onNext(snapshot))
      else onNext(snapshot)
    }
    return follow(place, options, answer, onError)
  }
  return { ...original, onSnapshot }
})

const { books, dogEars, loaded, error, hasUnsavedChanges, ...library } = useLibrary()
const { addBook, updateBook, deleteBook, restoreBook, finishDeleting, hasStopped } = library

const garden: StoredBook = { id: 'garden', title: 'Haven om natten', status: 'reading' }
const note: DogEar = { id: 'note', bookId: 'garden', kind: 'note', text: 'Duften.' }

async function setRules(content: string) {
  const url = `http://127.0.0.1:${EMULATOR_PORTS.e2e.firestore}/emulator/v1/projects/demo-laesel:securityRules`
  const body = JSON.stringify({ rules: { files: [{ name: 'firestore.rules', content }] } })
  expect((await fetch(url, { method: 'PUT', body })).ok).toBe(true)
}
const CLOSED = `rules_version = '2';
service cloud.firestore { match /databases/{database}/documents { match /{path=**} { allow read, write: if false; } } }`
const NO_DOG_EARS = `rules_version = '2';
service cloud.firestore { match /databases/{database}/documents { match /users/{uid}/books/{id} { allow read, write; } } }`

afterEach(() => {
  release()
  return setRules(rules)
})
afterAll(closeClients)

it('does not delete a book before its dog-ears have arrived', async () => {
  held = []
  const { uid } = await signUpNew()
  await writeUnchecked(uid, 'dogEars/note', note)
  await writeUnchecked(uid, 'books/garden', garden)
  await eventually(() => expect(books.value).toEqual([garden]))
  expect(loaded.value).toBe(false)
  await rejectsWith(deleteBook('garden'), 'offline')
  expect(books.value).toEqual([garden])

  await eventually(() => expect(held).not.toEqual([]))
  release()
  await eventually(() => expect(dogEars.value).toEqual([note]))
  expect(loaded.value).toBe(true)
})

it('keeps a new book on the shelf when it hears late that something before it is saved', async () => {
  const { uid } = await signUpNew()
  await writeUnchecked(uid, 'books/garden', garden)
  await eventually(() => expect([books.value.length, loaded.value]).toEqual([1, true]))
  heldList = 'books'
  held = []
  await updateBook('garden', { rating: 4 })
  // The change itself, and then only that it is saved.
  await eventually(() => expect(held).toHaveLength(2))
  const [showChange, tellSaved] = held.splice(0)
  showChange?.()
  await addBook({ ...garden, id: 'new' })
  tellSaved?.()
  expect(books.value.map(({ id }) => id)).toEqual(['garden', 'new'])
  release()
  await eventually(() => expect(hasUnsavedChanges.value).toBe(false))
  expect(books.value.map(({ id }) => id)).toEqual(['garden', 'new'])
})

it('takes no more changes when only the dog-ears have stopped', async () => {
  const { uid } = await signUpNew()
  await writeUnchecked(uid, 'books/garden', garden)
  await eventually(() => expect([books.value.length, loaded.value]).toEqual([1, true]))
  await setRules(NO_DOG_EARS)
  await disableNetwork(connect().database)
  await enableNetwork(connect().database)
  await eventually(() => expect(error.value).toEqual([{ kind: 'not-loaded', collection: 'dogEars', isWaiting: false }]))
  expect([books.value, loaded.value]).toEqual([[garden], false])
  await rejectsWith(updateBook('garden', { review: 'Afvist.' }), 'library-stopped')
  await rejectsWith(deleteBook('garden'), 'library-stopped')
  expect(hasStopped.value).toBe(true)
  expect(await onServer(uid, 'books/garden')).toEqual(garden)
})

it('takes no more changes when Firestore Firestore no longer tells what the server has', async () => {
  const { uid } = await signUpNew()
  await writeUnchecked(uid, 'books/garden', garden)
  await writeUnchecked(uid, 'books/other', { ...garden, id: 'other' })
  await eventually(() => expect([books.value.length, loaded.value]).toEqual([2, true]))
  const deleted = await deleteBook('other')

  // The server looks at the rules again when the connection is back.
  await setRules(CLOSED)
  await disableNetwork(connect().database)
  await enableNetwork(connect().database)
  await eventually(() =>
    expect(error.value).toEqual([
      { kind: 'not-loaded', collection: 'books', isWaiting: false },
      { kind: 'not-loaded', collection: 'dogEars', isWaiting: false },
    ]),
  )
  const changes = [
    updateBook('garden', { review: 'Afvist.' }),
    addBook({ ...garden, id: 'new' }),
    deleteBook('garden'),
    finishDeleting(deleted),
  ]
  await Promise.all(changes.map((change) => rejectsWith(change, 'library-stopped')))
  // Nothing on the shelf that is not saved, and the book that could not be deleted is back.
  expect(books.value).toEqual([garden, { ...garden, id: 'other' }])
  await restoreBook(deleted)
  expect(hasUnsavedChanges.value).toBe(false)
  expect(await onServer(uid, 'books/garden')).toEqual(garden)
})
