import { terminate } from 'firebase/firestore'
import { afterAll, expect, it } from 'vitest'
import { useAuth } from '../../src/data/auth'
import { useLibrary } from '../../src/data/library'
import { closeClients, connect, eventually, rejectsWith, signUpNew } from './clients'

const { books, loaded, error, hasUnsavedChanges, addBook } = useLibrary()

afterAll(closeClients)

// Firestore can break down for good. Ending it from here is as close as a test can come.
it('says so when the database has broken down, and still lets go of the books at sign-out', async () => {
  await signUpNew()
  await eventually(() => expect(loaded.value).toBe(true))
  await addBook({ id: 'own', title: 'Fyret', status: 'want' })
  await eventually(() => expect(hasUnsavedChanges.value).toBe(false))
  await terminate(connect().database)

  await rejectsWith(addBook({ id: 'new', title: 'Bjerget', status: 'want' }), 'library-stopped')
  expect(books.value).toHaveLength(1)
  await useAuth().signOut()
  expect([books.value, error.value, hasUnsavedChanges.value]).toEqual([[], null, false])
  await signUpNew()
  expect(loaded.value).toBe(false)
  expect(error.value).toContainEqual({ kind: 'not-loaded', collection: 'books' })
})
