import { afterAll, beforeAll, expect, it } from 'vitest'
import { PRACTICE_BOOKS, PRACTICE_DOG_EARS } from '../../scripts/practice-books.mjs'
import { TEST_USER, seed } from '../../scripts/seed.mjs'
import { useAuth } from '../../src/data/auth'
import { EMULATOR_PORTS } from '../../src/data/firebase'
import { useLibrary } from '../../src/data/library'
import { availableYears } from '../../src/logic/years'
import { closeClients, eventually, onServer } from './clients'

const { books, dogEars, loaded, error, addBook, deleteBook, finishDeleting, finishWaitingDeletes } = useLibrary()

beforeAll(async () => {
  await seed(EMULATOR_PORTS.e2e)
  await useAuth().signIn(TEST_USER.email, TEST_USER.password)
  await eventually(() => expect(loaded.value).toBe(true))
})
afterAll(closeClients)

it('gives Anna books of every kind, and all of them can be read', () => {
  expect(error.value).toBeNull()
  expect(books.value).toHaveLength(PRACTICE_BOOKS.length)
  expect(dogEars.value).toHaveLength(PRACTICE_DOG_EARS.length)
  expect(new Set(books.value.map(({ status }) => status))).toEqual(new Set(['want', 'reading', 'read']))
  expect(availableYears(books.value).length).toBeGreaterThan(2)
  expect(dogEars.value.every(({ bookId }) => books.value.some(({ id }) => id === bookId))).toBe(true)
})

it('gives the books to an Anna without any, and otherwise touches nothing', async () => {
  const uid = useAuth().user.value?.uid ?? ''
  await Promise.all(books.value.map(({ id }) => deleteBook(id)))
  await finishWaitingDeletes()
  const own = { id: 'own', title: 'Annas egen bog', status: 'want' } as const
  await addBook(own)
  await eventually(async () => expect(await onServer(uid, 'books/own')).toEqual(own))
  await seed(EMULATOR_PORTS.e2e)
  await eventually(() => expect(books.value).toEqual([own]))

  await finishDeleting(await deleteBook('own'))
  await eventually(async () => expect(await onServer(uid, 'books/own')).toBeUndefined())
  await seed(EMULATOR_PORTS.e2e)
  await eventually(() => expect(books.value).toHaveLength(PRACTICE_BOOKS.length))
})
