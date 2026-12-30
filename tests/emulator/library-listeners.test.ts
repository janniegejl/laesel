import { disableNetwork, enableNetwork } from 'firebase/firestore'
import type * as Firestore from 'firebase/firestore'
import { afterAll, afterEach, expect, it, vi } from 'vitest'
import { EMULATOR_PORTS } from '../../src/data/firebase'
import { useLibrary } from '../../src/data/library'
import type { DogEar, StoredBook } from '../../src/logic/types'
import { rules } from '../rules/database'
import { closeClients, connect, eventually, onServer, rejectsWith, signUpNew, writeUnchecked } from './clients'

/** While it is there, the answers about dog-ears stay in it, as over a slow connection. */
let held: (() => void)[] | undefined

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
      if (held && place.id === 'dogEars') held.push(() => onNext(snapshot))
      else onNext(snapshot)
    }
    return follow(place, options, answer, onError)
  }
  return { ...original, onSnapshot }
})

const { books, dogEars, loaded, error, hasUnsavedChanges, ...library } = useLibrary()
const { addBook, updateBook, deleteBook, restoreBook, finishDeleting } = library

const garden: StoredBook = { id: 'garden', title: 'Haven om natten', status: 'reading' }
const note: DogEar = { id: 'note', bookId: 'garden', kind: 'note', text: 'Duften.' }

async function setRules(content: string) {
  const url = `http://127.0.0.1:${EMULATOR_PORTS.e2e.firestore}/emulator/v1/projects/demo-laesel:securityRules`
  const body = JSON.stringify({ rules: { files: [{ name: 'firestore.rules', content }] } })
  expect((await fetch(url, { method: 'PUT', body })).ok).toBe(true)
}
const CLOSED = `rules_version = '2';
service cloud.firestore { match /databases/{database}/documents { match /{path=**} { allow read, write: if false; } } }`

afterEach(() => setRules(rules))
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
  held.forEach((answer) => {
    answer()
  })
  held = undefined
  await eventually(() => expect(dogEars.value).toEqual([note]))
  expect(loaded.value).toBe(true)
})

it('takes no more changes when Firestore no longer tells what the server has', async () => {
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
