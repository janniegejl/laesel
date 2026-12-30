import { terminate } from 'firebase/firestore'
import { afterAll, expect, it } from 'vitest'
import { deleteAccount } from '../../src/data/account'
import { useAuth } from '../../src/data/auth'
import { exportCopy } from '../../src/data/copy'
import { useLibrary } from '../../src/data/library'
import { PASSWORD, closeClients, connect, eventually, onServer, rejectsWith, signUpNew } from './clients'

const { books, loaded, error, hasUnsavedChanges, addBook } = useLibrary()

afterAll(closeClients)

// Firestore can break down for good. Ending it from here is as close as a test can come.
it('says so when the database has broken down, and still lets go of the books at sign-out', async () => {
  const { uid } = await signUpNew()
  await eventually(() => expect(loaded.value).toBe(true))
  await addBook({ id: 'own', title: 'Fyret', status: 'want' })
  await eventually(() => expect(hasUnsavedChanges.value).toBe(false))
  await terminate(connect().database)

  await rejectsWith(addBook({ id: 'new', title: 'Bjerget', status: 'want' }), 'library-stopped')
  // Waiting does not help, so these must not ask for it.
  await rejectsWith(exportCopy(), 'library-stopped')
  await rejectsWith(deleteAccount({ method: 'password', password: PASSWORD }), 'library-stopped')
  expect(await onServer(uid, 'books/own')).toBeDefined()
  expect(books.value).toHaveLength(1)
  await useAuth().signOut()
  expect([books.value, error.value, hasUnsavedChanges.value]).toEqual([[], null, false])
  await signUpNew()
  expect(loaded.value).toBe(false)
  expect(error.value).toContainEqual({ kind: 'not-loaded', collection: 'books', isWaiting: false })
})
