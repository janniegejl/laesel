import { deleteDoc, deleteField, disableNetwork, enableNetwork, updateDoc } from 'firebase/firestore'
import { afterAll, afterEach, beforeEach, describe, expect, expectTypeOf, it } from 'vitest'
import { effectScope } from 'vue'
import { useAuth } from '../../src/data/auth'
import { useLibrary } from '../../src/data/library'
import type { DogEar, StoredBook } from '../../src/logic/types'
import type { Reading } from '../../src/logic/years'
import {
  PASSWORD,
  aMoment,
  closeClients,
  connect,
  eventually,
  onServer,
  otherTab,
  rejectsWith,
  signUpNew,
  writeUnchecked,
} from './clients'

// The first page that asks for the library is closed again. The library has to live on.
const firstPage = effectScope()
firstPage.run(useLibrary)
firstPage.stop()

const { books, dogEars, loaded, error, hasUnsavedChanges, addBook, updateBook, deleteBook, restoreBook } = useLibrary()
const { signIn, signOut } = useAuth()

const lighthouse: StoredBook = {
  id: 'lighthouse',
  title: 'Fyret',
  author: 'Otto Falk',
  status: 'read',
  genre: 'other',
  customGenre: 'Krimi',
  finished: '2025',
  previousReads: [{ started: '', finished: '2019' }],
  size: { w: 135, h: 210, d: 22 },
  companionIds: ['garden'],
  legacy: '{"mood":{"lys":3}}',
}
const { customGenre: _words, ...withoutGenre } = lighthouse
const garden: StoredBook = { id: 'garden', title: 'Haven om natten', status: 'reading', companionIds: ['lighthouse'] }
const quote: DogEar = { id: 'quote', bookId: 'lighthouse', kind: 'quote', text: 'Havet svarede ikke.', page: 12 }
const note: DogEar = { id: 'note', bookId: 'lighthouse', kind: 'note', text: 'Læs slutningen igen.' }
const gardenNote: DogEar = { id: 'garden-note', bookId: 'garden', kind: 'note', text: 'Duften.' }

let isOffline = false
async function offline() {
  isOffline = true
  await disableNetwork(connect().database)
}
/** Only after offline(). Enabling it twice makes Firestore open two streams at once, and then it breaks down. */
async function online() {
  if (isOffline) await enableNetwork(connect().database)
  isOffline = false
}
const book = (id: string) => books.value.find((found) => found.id === id)
const isSaved = () => eventually(() => expect(hasUnsavedChanges.value).toBe(false))

let uid = ''
let email = ''

async function fillLibrary() {
  await Promise.all([
    ...[lighthouse, garden].map((data) => writeUnchecked(uid, `books/${data.id}`, data)),
    ...[quote, note, gardenNote].map((data) => writeUnchecked(uid, `dogEars/${data.id}`, data)),
  ])
  await eventually(() => {
    expect([loaded.value, books.value.length, dogEars.value.length]).toEqual([true, 2, 3])
  })
}

beforeEach(async () => {
  ;({ uid, email } = await signUpNew())
  await fillLibrary()
})
afterEach(online)
afterAll(closeClients)

describe('updateBook', () => {
  it('lets changes to different fields in two tabs both survive', async () => {
    await offline()
    await updateBook('lighthouse', { rating: 4 })
    await updateDoc(otherTab(uid).at('books/lighthouse'), { review: 'Skrevet i den anden fane.' })
    await online()
    await isSaved()
    const expected = { ...lighthouse, rating: 4, review: 'Skrevet i den anden fane.' }
    // Everything else is as it was, also what the old app had in `legacy`.
    expect(await onServer(uid, 'books/lighthouse')).toEqual(expected)
    await eventually(() => expect(book('lighthouse')).toEqual(expected))
  })

  it('keeps two changes that are made at the same moment', async () => {
    await Promise.all([updateBook('garden', { rating: 3 }), updateBook('garden', { currentPage: 9 })])
    const expected = { ...garden, rating: 3, currentPage: 9 }
    expect(book('garden')).toEqual(expected)
    await isSaved()
    expect(await onServer(uid, 'books/garden')).toEqual(expected)
  })

  it('removes a field that is given as undefined', async () => {
    await updateBook('lighthouse', { finished: undefined, status: 'reading' })
    await isSaved()
    const { finished, ...rest } = lighthouse
    expect(finished).toBe('2025')
    expect(await onServer(uid, 'books/lighthouse')).toEqual({ ...rest, status: 'reading' })
  })

  it('lets customGenre follow the genre', async () => {
    await updateBook('lighthouse', { genre: 'novel' })
    await updateBook('garden', { genre: 'other', customGenre: 'Haveroman' })
    await isSaved()
    expect(error.value).toBeNull()
    expect(await onServer(uid, 'books/lighthouse')).not.toHaveProperty('customGenre')
    expect(await onServer(uid, 'books/garden')).toMatchObject({ genre: 'other', customGenre: 'Haveroman' })
  })

  it('refuses what does not fit, before anything is saved', async () => {
    await rejectsWith(updateBook('garden', { genre: 'other' }), 'invalid-book')
    await rejectsWith(updateBook('garden', { title: undefined }), 'invalid-book')
    await rejectsWith(updateBook('garden', { id: 'another' }), 'invalid-book')
    await rejectsWith(updateBook('garden', { unknown: 1 } as Partial<StoredBook>), 'invalid-book')
    await rejectsWith(updateBook('gone', { rating: 1 }), 'book-not-found')
    expect(hasUnsavedChanges.value).toBe(false)
    expect(book('garden')).toEqual(garden)
  })

  it('does not take a book as it was at one of its readings', () => {
    expectTypeOf<Reading>().not.toExtend<Parameters<typeof addBook>[0]>()
    expectTypeOf<Reading>().not.toExtend<Parameters<typeof updateBook>[1]>()
  })
})

describe('addBook', () => {
  const added: StoredBook = { id: 'new', title: 'Bjerget', status: 'want' }

  it('saves the book, without the fields that are undefined', async () => {
    await addBook({ ...added, author: undefined })
    expect(book('new')).toEqual(added)
    await isSaved()
    expect(await onServer(uid, 'books/new')).toEqual(added)
  })

  it('never replaces a book, also not one that cannot be read', async () => {
    const broken = { id: 'broken', title: 'Uden status' }
    await writeUnchecked(uid, 'books/broken', broken)
    await eventually(() => expect(error.value).not.toBeNull())
    await rejectsWith(addBook({ ...added, id: 'broken' }), 'invalid-book')
    await rejectsWith(addBook({ ...added, id: 'garden' }), 'invalid-book')
    expect(await onServer(uid, 'books/broken')).toEqual(broken)
  })
})

describe('deleteBook and restoreBook', () => {
  it('removes a book with its dog-ears, and brings exactly the same back', async () => {
    await updateBook('lighthouse', { rating: 5 })
    // At once, so what was just written has to be in what can be restored.
    const deleted = await deleteBook('lighthouse')
    expect([books.value, dogEars.value]).toEqual([[garden], [gardenNote]])
    await isSaved()
    expect(await onServer(uid, 'books/lighthouse')).toBeUndefined()
    expect(await onServer(uid, 'dogEars/quote')).toBeUndefined()
    expect(await onServer(uid, 'dogEars/note')).toBeUndefined()
    // As in the old app, the other book still points at it, so an undo also mends that.
    expect(await onServer(uid, 'books/garden')).toEqual(garden)

    await restoreBook(deleted)
    await isSaved()
    expect(await onServer(uid, 'books/lighthouse')).toEqual({ ...lighthouse, rating: 5 })
    expect(await onServer(uid, 'dogEars/quote')).toEqual(quote)
    expect(await onServer(uid, 'dogEars/note')).toEqual(note)
    expect(dogEars.value).toHaveLength(3)
  })

  it('does not restore over a book that is there', async () => {
    const deleted = await deleteBook('lighthouse')
    await restoreBook(deleted)
    await updateBook('lighthouse', { review: 'Skrevet bagefter.' })
    await restoreBook(deleted)
    await isSaved()
    expect(await onServer(uid, 'books/lighthouse')).toMatchObject({ review: 'Skrevet bagefter.' })
  })

  it('does not restore the book of one user to another', async () => {
    const deleted = await deleteBook('lighthouse')
    const { uid: other } = await signUpNew()
    await rejectsWith(restoreBook(deleted), 'signed-out')
    expect(await onServer(other, 'books/lighthouse')).toBeUndefined()
  })
})

describe('without a connection', () => {
  it('goes on at once, says that it is not saved, and saves when the connection is back', async () => {
    await offline()
    await updateBook('garden', { currentPage: 40 })
    expect(book('garden')?.currentPage).toBe(40)
    expect(hasUnsavedChanges.value).toBe(true)
    await aMoment()
    expect(hasUnsavedChanges.value).toBe(true)
    expect(await onServer(uid, 'books/garden')).toEqual(garden)
    await online()
    await isSaved()
    expect(await onServer(uid, 'books/garden')).toMatchObject({ currentPage: 40 })
  })

  it('also says so after a deletion, which Firestore itself does not count', async () => {
    await offline()
    await deleteBook('garden')
    await aMoment()
    expect(hasUnsavedChanges.value).toBe(true)
    await online()
    await isSaved()
    expect(await onServer(uid, 'books/garden')).toBeUndefined()
  })

  it('tells when the server refuses the change later', async () => {
    await offline()
    // Another tab deletes one book, and gives the other a genre that has no words of its own.
    await updateBook('garden', { review: 'Skrevet uden net.' })
    await updateBook('lighthouse', { customGenre: 'Gys' })
    await deleteDoc(otherTab(uid).at('books/garden'))
    await updateDoc(otherTab(uid).at('books/lighthouse'), { genre: 'novel', customGenre: deleteField() })
    await online()
    const refused = [
      { kind: 'not-saved', collection: 'books', id: 'garden' },
      { kind: 'not-saved', collection: 'books', id: 'lighthouse' },
    ]
    await eventually(() => expect(error.value).toEqual(refused))
    // The shelf shows what the server has, and more news from it does not take the message away.
    await updateDoc(otherTab(uid).at('books/lighthouse'), { rating: 1 })
    await eventually(() => expect(books.value).toEqual([{ ...withoutGenre, genre: 'novel', rating: 1 }]))
    expect([error.value, hasUnsavedChanges.value]).toEqual([refused, false])
    // A change that is saved does.
    await updateBook('lighthouse', { rating: 2 })
    await eventually(() => expect(error.value).toEqual(refused.slice(0, 1)))
  })

  it('still tells of a refused change when the next one of the same book is saved', async () => {
    await offline()
    await updateBook('lighthouse', { customGenre: 'Gys' })
    await updateBook('lighthouse', { rating: 3 })
    await updateDoc(otherTab(uid).at('books/lighthouse'), { genre: 'novel', customGenre: deleteField() })
    await online()
    await isSaved()
    expect(await onServer(uid, 'books/lighthouse')).toEqual({ ...withoutGenre, genre: 'novel', rating: 3 })
    expect(error.value).toEqual([{ kind: 'not-saved', collection: 'books', id: 'lighthouse' }])
  })

  it('does not show an empty shelf as if it were loaded', async () => {
    await signOut()
    await offline()
    await signIn(email, PASSWORD)
    await eventually(() =>
      expect(error.value).toEqual([
        { kind: 'not-loaded', collection: 'books' },
        { kind: 'not-loaded', collection: 'dogEars' },
      ]),
    )
    expect(loaded.value).toBe(false)
    await rejectsWith(deleteBook('garden'), 'offline')
    await online()
    await eventually(() => expect(loaded.value).toBe(true))
    expect(error.value).toBeNull()
    expect(books.value).toHaveLength(2)
  })
})

it('skips a document that cannot be read, names it and shows the rest', async () => {
  await writeUnchecked(uid, 'books/broken', { id: 'broken', title: 'Hemmelig titel', status: 'lost' })
  await writeUnchecked(uid, 'dogEars/moved', { ...quote, id: 'another' })
  await eventually(() =>
    expect(error.value).toEqual([
      { kind: 'unreadable', collection: 'books', id: 'broken' },
      { kind: 'unreadable', collection: 'dogEars', id: 'moved' },
    ]),
  )
  expect([books.value.length, dogEars.value.length]).toEqual([2, 3])
})

describe('a change of user', () => {
  const nothing = [[], [], false, null, false]
  const inMemory = () => [books.value, dogEars.value, loaded.value, error.value, hasUnsavedChanges.value]

  it('leaves nothing in memory after signing out, also when more arrives', async () => {
    await signOut()
    expect(inMemory()).toEqual(nothing)
    await writeUnchecked(uid, 'books/late', { ...garden, id: 'late' })
    await aMoment()
    expect(inMemory()).toEqual(nothing)
    await rejectsWith(addBook({ ...garden, id: 'new' }), 'signed-out')
  })

  it('shows only the books of the new user when one signs in straight after another', async () => {
    const { uid: second } = await signUpNew()
    expect(inMemory()).toEqual(nothing)
    // One for each. Only the second may arrive.
    await writeUnchecked(uid, 'books/late', { ...garden, id: 'late' })
    await writeUnchecked(second, 'books/own', { ...garden, id: 'own' })
    await eventually(() => expect(books.value.map(({ id }) => id)).toEqual(['own']))
    await aMoment()
    expect([books.value.map(({ id }) => id), dogEars.value, error.value]).toEqual([['own'], [], null])
  })

  it('drops an answer that was on its way to the user before', async () => {
    await signOut()
    await signIn(email, PASSWORD)
    // The answer for the first user has been asked for and is not here yet.
    expect(books.value).toEqual([])
    await signUpNew()
    await eventually(() => expect(loaded.value).toBe(true))
    await aMoment()
    expect([books.value, dogEars.value]).toEqual([[], []])
  })

  it('keeps what was not saved for the user who wrote it, and sends it when that user is back', async () => {
    await offline()
    await updateBook('garden', { review: 'Ikke sendt endnu.' })
    const { uid: second } = await signUpNew()
    expect(inMemory()).toEqual(nothing)
    await online()
    await eventually(() => expect(loaded.value).toBe(true))
    expect([books.value, hasUnsavedChanges.value, error.value]).toEqual([[], false, null])
    expect(await onServer(second, 'books/garden')).toBeUndefined()
    expect(await onServer(uid, 'books/garden')).toEqual(garden)
    await signIn(email, PASSWORD)
    await isSaved()
    expect(await onServer(uid, 'books/garden')).toMatchObject({ review: 'Ikke sendt endnu.' })
  })
})
