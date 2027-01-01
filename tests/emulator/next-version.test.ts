// The version after this one has written to the database: in another tab, or before the release was taken back.
import { afterAll, afterEach, expect, it } from 'vitest'
import { exportCopy, planImport, runImport } from '../../src/data/copy'
import { EMULATOR_PORTS } from '../../src/data/firebase'
import { useLibrary } from '../../src/data/library'
import { LIMITS } from '../../src/logic/limits'
import { rules } from '../rules/database'
import { allOnServer, closeClients, eventually, onServer, rejectsWith, signUpNew, writeUnchecked } from './clients'

const { books, dogEars, error, hasUnsavedChanges, addBook, updateBook, refusedChanges } = useLibrary()

const shown = { id: 'garden', title: 'Haven om natten', status: 'read', review: 'Mørk og god.' } as const
const newer = { ...shown, genre: 'poetry', mood: { day: 'glad' }, size: { w: 1, h: 2, d: 3, weight: 4 } }
const legacyOf = (data: unknown): unknown => JSON.parse(String((data as { legacy?: string }).legacy))
const note = { id: 'note', bookId: 'garden', kind: 'note', text: 'Duften.' } as const

async function setRules(content: string) {
  const url = `http://127.0.0.1:${EMULATOR_PORTS.e2e.firestore}/emulator/v1/projects/demo-laesel:securityRules`
  const body = JSON.stringify({ rules: { files: [{ name: 'firestore.rules', content }] } })
  expect((await fetch(url, { method: 'PUT', body })).ok).toBe(true)
}
/** The rules come out together with the newer version, and are not taken back with it. */
const newerRules = rules
  .replace("'addedAt', 'legacy'", "'addedAt', 'legacy', 'mood'")
  .replace('novel|', 'novel|poetry|')
  .replace("['w', 'h', 'd']", "['w', 'h', 'd', 'weight']")

afterEach(() => setRules(rules))
afterAll(closeClients)

it('shows, changes, copies out and brings in to a new account what it does not know all of', async () => {
  await setRules(newerRules)
  const { uid } = await signUpNew()
  await writeUnchecked(uid, 'books/garden', newer)
  await writeUnchecked(uid, 'dogEars/note', { ...note, colour: 'red' })
  await writeUnchecked(uid, 'settings/goals', { currentGoal: 12, perMonth: 2 })
  const size = { w: 1, h: 2, d: 3 }
  await eventually(() => expect([books.value, dogEars.value]).toEqual([[{ ...shown, size }], [note]]))
  expect(error.value).toBeNull()

  await updateBook('garden', { review: 'Endnu bedre.' })
  await eventually(() => expect(hasUnsavedChanges.value).toBe(false))
  expect(await onServer(uid, 'books/garden')).toEqual({ ...newer, review: 'Endnu bedre.' })

  const { html, unreadable } = await exportCopy()
  expect(unreadable).toBe(0)
  await setRules(rules)
  const { uid: second } = await signUpNew()
  const { refused, saved } = await runImport(await planImport(html), () => undefined)
  expect([refused, saved]).toEqual([[], 4])
  const book = await onServer(second, 'books/garden')
  expect(book).toMatchObject({ ...shown, review: 'Endnu bedre.', size })
  const { genre, mood, size: whole } = newer
  expect(legacyOf(book)).toEqual({ laeselNewer: { genre, mood, size: whole } })
  const dogEar = await onServer(second, 'dogEars/note')
  expect(legacyOf(dogEar)).toEqual({ laeselNewer: { colour: 'red' } })
  expect(await onServer(second, 'settings/goals')).toEqual({ currentGoal: 12 })
  expect(legacyOf(await onServer(second, 'settings/legacy'))).toEqual({
    laeselUnreadable: [{ collection: 'settings', id: 'goals', data: { currentGoal: 12, perMonth: 2 } }],
  })
  // And the same copy again finds nothing new and nothing different.
  expect(await planImport(html)).toMatchObject({ newBooks: [], newDogEars: [], differing: [], leftOut: [] })

  // Only when she changes the very field does the value go.
  await setRules(newerRules)
  await writeUnchecked(second, 'books/garden', newer)
  await eventually(() => expect(books.value[0]).toEqual({ ...shown, size }))
  await updateBook('garden', { genre: 'essays' })
  await eventually(() => expect(hasUnsavedChanges.value).toBe(false))
  expect(await onServer(second, 'books/garden')).toEqual({ ...newer, genre: 'essays' })
})

it('makes a copy of many such books, and brings them all back', async () => {
  const { uid } = await signUpNew()
  const review = 'x'.repeat(1500)
  const ids = Array.from({ length: 50 }, (_, index) => `b${index}`)
  await Promise.all(ids.map((id) => writeUnchecked(uid, `books/${id}`, { ...newer, id, review })))
  const { html, unreadable } = await exportCopy()
  expect(unreadable).toBe(0)
  const { uid: second } = await signUpNew()
  await runImport(await planImport(html), () => undefined)
  const found = Object.values(await allOnServer(second, 'books'))
  expect(found).toHaveLength(50)
  expect(found.every((book) => (book as { review: string }).review === review)).toBe(true)
})

it('can still copy out a book with a picture as large as one may be, and bring it back', async () => {
  // A field this version does not know, as large as the picture of a cover in the next one.
  await setRules(newerRules)
  const { uid } = await signUpNew()
  const mood = 'A'.repeat(LIMITS.photo)
  await writeUnchecked(uid, 'books/garden', { ...shown, mood })
  const { html, unreadable } = await exportCopy()
  expect(unreadable).toBe(0)
  await setRules(rules)
  const { uid: second } = await signUpNew()
  const { refused } = await runImport(await planImport(html), () => undefined)
  expect(refused).toEqual([])
  expect(legacyOf(await onServer(second, 'books/garden'))).toEqual({ laeselNewer: { mood } })
})

it('says something else of a book that is there and cannot be shown than of one that is gone', async () => {
  const { uid } = await signUpNew()
  await writeUnchecked(uid, 'books/garden', { ...shown, status: 'paused' })
  await eventually(() => expect(error.value).toEqual([{ kind: 'unreadable', collection: 'books', id: 'garden' }]))
  await rejectsWith(updateBook('garden', { review: 'Nyt.' }), 'book-unreadable')
  await rejectsWith(updateBook('gone', { review: 'Nyt.' }), 'book-not-found')
})

it('changes another field of a book with a text longer than this version may write', async () => {
  await setRules(newerRules.replaceAll('20000', '30000'))
  const { uid } = await signUpNew()
  const long = { ...shown, review: 'x'.repeat(20_001) }
  await writeUnchecked(uid, 'books/garden', long)
  await eventually(() => expect(books.value).toEqual([long]))
  await updateBook('garden', { rating: 4 })
  await updateBook('garden', { rating: undefined, isFavorite: true })
  expect(books.value).toStrictEqual([{ ...long, isFavorite: true }])
  await eventually(() => expect(hasUnsavedChanges.value).toBe(false))
  expect(await onServer(uid, 'books/garden')).toEqual({ ...long, isFavorite: true })
  await rejectsWith(updateBook('garden', { review: `${long.review}x` }), 'invalid-book')
})

it('still writes only what this version knows', async () => {
  await signUpNew()
  await rejectsWith(addBook(newer as never), 'invalid-book')
  await addBook(shown)
  await rejectsWith(updateBook('garden', { mood: 'glad' } as never), 'invalid-book')
  await rejectsWith(updateBook('garden', { genre: 'poetry' as never }), 'invalid-book')
  expect(refusedChanges.value).toEqual([])
})
