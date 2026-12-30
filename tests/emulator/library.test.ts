import { inspect } from 'node:util'
import { deleteDoc, deleteField, disableNetwork, enableNetwork, setDoc, updateDoc } from 'firebase/firestore'
import { signOut as signOutElsewhere } from 'firebase/auth'
import { afterAll, afterEach, beforeEach, describe, expect, expectTypeOf, it } from 'vitest'
import { effectScope, reactive, watch } from 'vue'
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

const { books, dogEars, loaded, error, hasUnsavedChanges, ...library } = useLibrary()
const { addBook, updateBook, deleteBook, restoreBook, finishDeleting, finishWaitingDeletes } = library
const { refusedChanges, hasRefusedChanges, forgetRefused } = library
const { user, signIn, signOut } = useAuth()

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

  it('never puts what the book says into the error', async () => {
    const wrong = { review: 'Hemmelig tekst', rating: 99, status: 'hemmelig status' } as unknown as Partial<StoredBook>
    const problem: unknown = await updateBook('garden', wrong).catch((thrown: unknown) => thrown)
    expect(problem).toMatchObject({ code: 'invalid-book' })
    expect(inspect(problem, { depth: Infinity, showHidden: true })).not.toMatch(/hemmelig|haven om natten/i)
  })

  it('leaves the other books and the dog-ears as the same objects', async () => {
    const [lighthouseBefore, dogEarsBefore] = [book('lighthouse'), dogEars.value]
    let shown = 0
    const stop = watch(books, () => (shown += 1), { flush: 'sync' })
    await updateBook('garden', { rating: 3 })
    await isSaved()
    await updateDoc(otherTab(uid).at('books/garden'), { rating: 4 })
    await eventually(() => expect(book('garden')?.rating).toBe(4))
    stop()
    expect(book('lighthouse')).toBe(lighthouseBefore)
    expect(dogEars.value).toBe(dogEarsBefore)
    // Here at once, from Firestore's memory, and from the other tab. Not when only "saved" is told.
    expect(shown).toBe(3)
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

describe('deleting a book', () => {
  const both = [[expect.objectContaining({ id: 'garden' }), expect.anything()], expect.objectContaining({ length: 3 })]

  it('only hides it with its dog-ears, until the deletion is finished', async () => {
    const deleted = await deleteBook('lighthouse')
    expect([books.value, dogEars.value]).toEqual([[garden], [gardenNote]])
    // Nothing waits for the server, so the page does not say that something is not saved.
    expect(hasUnsavedChanges.value).toBe(false)
    await rejectsWith(updateBook('lighthouse', { rating: 1 }), 'book-not-found')
    await rejectsWith(addBook(lighthouse), 'invalid-book')
    await aMoment()
    expect(await onServer(uid, 'books/lighthouse')).toEqual(lighthouse)
    // Added on another device while the undo message shows. It belongs to the book and goes with it.
    const late: DogEar = { ...note, id: 'late' }
    await setDoc(otherTab(uid).at('dogEars/late'), late)
    await aMoment()
    expect(dogEars.value).toEqual([gardenNote])

    await finishDeleting(deleted)
    expect(hasUnsavedChanges.value).toBe(true)
    await isSaved()
    const names = ['books/lighthouse', 'dogEars/quote', 'dogEars/note', 'dogEars/late']
    expect(await Promise.all(names.map((name) => onServer(uid, name)))).toEqual(names.map(() => undefined))
    // As in the old app, the other book still points at it.
    expect(await onServer(uid, 'books/garden')).toEqual(garden)
    expect([books.value, dogEars.value]).toEqual([[garden], [gardenNote]])
    // Too late to undo.
    await rejectsWith(restoreBook(deleted), 'book-not-found')
  })

  it('is undone without writing, so newer text from another device survives', async () => {
    await offline()
    const deleted = await deleteBook('lighthouse')
    await restoreBook(deleted)
    expect(hasUnsavedChanges.value).toBe(false)
    await updateDoc(otherTab(uid).at('books/lighthouse'), { review: 'En lang anmeldelse.' })
    await updateDoc(otherTab(uid).at('dogEars/quote'), { text: 'Rettet et andet sted.' })
    await online()
    await eventually(() => expect(book('lighthouse')?.review).toBe('En lang anmeldelse.'))
    await aMoment()
    expect(await onServer(uid, 'books/lighthouse')).toEqual({ ...lighthouse, review: 'En lang anmeldelse.' })
    expect(await onServer(uid, 'dogEars/quote')).toEqual({ ...quote, text: 'Rettet et andet sted.' })
  })

  it('shows the book as it is now when it was edited while it was hidden', async () => {
    const deleted = await deleteBook('lighthouse')
    await updateDoc(otherTab(uid).at('books/lighthouse'), { review: 'Skrevet imens.' })
    await updateDoc(otherTab(uid).at('dogEars/quote'), { text: 'Rettet imens.' })
    await aMoment()
    expect(books.value).toEqual([garden])
    await restoreBook(deleted)
    expect(book('lighthouse')).toEqual({ ...lighthouse, review: 'Skrevet imens.' })
    expect(dogEars.value).toContainEqual({ ...quote, text: 'Rettet imens.' })
  })

  it('does not overwrite a book that was put back and edited elsewhere after it was deleted here', async () => {
    const deleted = await deleteBook('lighthouse')
    await finishDeleting(deleted)
    await isSaved()
    await offline()
    const newer = { ...lighthouse, review: 'Lagt ind igen og rettet.' }
    await setDoc(otherTab(uid).at('books/lighthouse'), newer)
    await rejectsWith(restoreBook(deleted), 'book-not-found')
    await finishDeleting(deleted)
    await online()
    await eventually(() => expect(book('lighthouse')).toEqual(newer))
    await aMoment()
    expect(await onServer(uid, 'books/lighthouse')).toEqual(newer)
  })

  it('finishes nothing after an undo, and an old undo message does not finish a new deletion', async () => {
    const first = await deleteBook('lighthouse')
    await restoreBook(first)
    await finishDeleting(first)
    expect([books.value, dogEars.value]).toEqual(both)
    // A page may keep it in its own state, which wraps it.
    const second = reactive(await deleteBook('lighthouse'))
    await finishDeleting(first)
    expect(hasUnsavedChanges.value).toBe(false)
    await restoreBook(second)
    expect([books.value, dogEars.value]).toEqual(both)
    await aMoment()
    expect(await onServer(uid, 'books/lighthouse')).toEqual(lighthouse)
  })

  it('leaves the book when the user changes before it is finished', async () => {
    const deleted = await deleteBook('lighthouse')
    const { uid: other } = await signUpNew()
    await rejectsWith(restoreBook(deleted), 'signed-out')
    await finishDeleting(deleted)
    expect(hasUnsavedChanges.value).toBe(false)
    await signIn(email, PASSWORD)
    await eventually(() => expect(book('lighthouse')).toEqual(lighthouse))
    expect(await onServer(other, 'books/lighthouse')).toBeUndefined()
  })

  it('can finish everything that waits before signing out', async () => {
    await deleteBook('lighthouse')
    await deleteBook('garden')
    await finishWaitingDeletes()
    expect(hasUnsavedChanges.value).toBe(true)
    await isSaved()
    expect(await onServer(uid, 'books/lighthouse')).toBeUndefined()
    expect(await onServer(uid, 'books/garden')).toBeUndefined()
    expect(await onServer(uid, 'dogEars/quote')).toBeUndefined()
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
    await finishDeleting(await deleteBook('garden'))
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
    // But what she wrote is kept, the whole book too, until she has taken it or let it go.
    const [first, second] = refusedChanges.value
    const review = 'Skrevet uden net.'
    expect(first).toStrictEqual({ uid, bookId: 'garden', book: { ...garden, review }, changes: { review } })
    expect(second).toMatchObject({ bookId: 'lighthouse', changes: { genre: 'other', customGenre: 'Gys' } })
    for (const { kept } of [reactive({ kept: first }), { kept: second }]) if (kept) forgetRefused(kept)
    expect([refusedChanges.value, hasRefusedChanges.value, error.value]).toEqual([[], false, null])
  })

  it('keeps the newest of each refused field, and never forgets one that came after what she saw', async () => {
    const refuse = async (...changes: Partial<StoredBook>[]) => {
      await offline()
      for (const change of changes) await updateBook('garden', change)
      await deleteDoc(otherTab(uid).at('books/garden'))
      await online()
      await isSaved()
      // The refusal can come before the news that the book is gone.
      await eventually(() => expect(book('garden')).toBeUndefined())
      return refusedChanges.value
    }
    const changes = { review: 'Anden.', summary: 'Handlingen.', rating: undefined }
    const [seen] = await refuse({ review: 'Første.', summary: 'Handlingen.' }, { review: 'Anden.', rating: undefined })
    expect(seen?.changes).toStrictEqual(changes)
    // She puts the book back, and it happens again.
    await addBook(garden)
    await isSaved()
    expect(refusedChanges.value).toEqual([seen])
    await refuse({ review: 'Tredje.' })
    if (seen) forgetRefused(seen)
    expect(refusedChanges.value).toStrictEqual([
      {
        uid,
        bookId: 'garden',
        book: { ...garden, review: 'Tredje.', summary: 'Handlingen.' },
        changes: { ...changes, review: 'Tredje.' },
      },
    ])
  })

  it('never offers a refused text again when she has saved a newer one in its place', async () => {
    await offline()
    await updateBook('lighthouse', { customGenre: 'Gys', review: 'Gammel.', summary: 'Handlingen.', blurb: 'Først.' })
    // Written before anybody knows that the first will be refused.
    await updateBook('lighthouse', { blurb: 'Bagefter.' })
    await updateDoc(otherTab(uid).at('books/lighthouse'), { genre: 'novel', customGenre: deleteField() })
    await online()
    await isSaved()
    expect(refusedChanges.value).toMatchObject([{ changes: { review: 'Gammel.', summary: 'Handlingen.' } }])
    await updateBook('lighthouse', { review: 'Ny og bedre.' })
    await isSaved()
    const [kept] = refusedChanges.value
    expect(kept?.changes).toStrictEqual({ genre: 'other', customGenre: 'Gys', summary: 'Handlingen.' })
    // If the book is deleted elsewhere, this is what she gets back.
    expect(kept?.book).toMatchObject({ review: 'Ny og bedre.', blurb: 'Bagefter.' })
    await updateBook('lighthouse', { genre: 'essays', summary: '' })
    await isSaved()
    expect([refusedChanges.value, error.value]).toEqual([[], null])
  })

  it('says nothing about a refused change when all of it was replaced while both were waiting', async () => {
    await offline()
    await updateBook('lighthouse', { customGenre: 'Gys' })
    await updateBook('lighthouse', { genre: 'essays' })
    await updateDoc(otherTab(uid).at('books/lighthouse'), { genre: 'novel', customGenre: deleteField() })
    await online()
    await isSaved()
    expect(await onServer(uid, 'books/lighthouse')).toMatchObject({ genre: 'essays' })
    expect([refusedChanges.value, error.value]).toEqual([[], null])
  })

  it('never shows what was refused to another user, but says that the tab holds something', async () => {
    await offline()
    await updateBook('garden', { review: 'Kun min.' })
    await deleteDoc(otherTab(uid).at('books/garden'))
    await online()
    await isSaved()
    await signUpNew()
    expect([refusedChanges.value, hasRefusedChanges.value]).toEqual([[], true])
    await signIn(email, PASSWORD)
    expect(refusedChanges.value).toMatchObject([{ changes: { review: 'Kun min.' } }])
    const [mine] = refusedChanges.value
    if (mine) forgetRefused(mine)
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
        { kind: 'not-loaded', collection: 'books', isWaiting: false },
        { kind: 'not-loaded', collection: 'dogEars', isWaiting: false },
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

  it('keeps what was not saved for the user who wrote it, says so, and sends it when that user is back', async () => {
    await offline()
    await updateBook('garden', { review: 'Ikke sendt endnu.' })
    // As when she signs out in another tab: Firebase tells it, and nobody asked this tab first.
    await signOutElsewhere(connect().auth)
    const unsent = [{ kind: 'unsent' }]
    await eventually(() => expect(user.value).toBeNull())
    expect(inMemory()).toEqual([[], [], false, unsent, true])

    const { uid: second } = await signUpNew()
    await online()
    await eventually(() => expect(loaded.value).toBe(true))
    expect(inMemory()).toEqual([[], [], true, unsent, true])
    expect(await onServer(second, 'books/garden')).toBeUndefined()
    expect(await onServer(uid, 'books/garden')).toEqual(garden)

    const told: unknown[] = []
    const stop = watch(error, (now) => told.push(now), { flush: 'sync' })
    await signIn(email, PASSWORD)
    await isSaved()
    await eventually(() => expect(loaded.value).toBe(true))
    stop()
    expect(await onServer(uid, 'books/garden')).toMatchObject({ review: 'Ikke sendt endnu.' })
    // Nothing about books that cannot be loaded: the connection was there all the time.
    expect(told).toEqual([null])
  })
})

describe('a dog-ear', () => {
  it('is saved, changed without losing what the form does not know, and deleted', async () => {
    const { uid } = await signUpNew()
    await eventually(() => expect(loaded.value).toBe(true))
    await addBook(garden)
    const { saveDogEar, deleteDogEar } = useLibrary()

    await saveDogEar({ ...gardenNote, page: 4 })
    await eventually(async () => expect(await onServer(uid, 'dogEars/garden-note')).toMatchObject({ page: 4 }))

    await saveDogEar(gardenNote)
    await eventually(async () => expect(await onServer(uid, 'dogEars/garden-note')).toStrictEqual(gardenNote))

    // Only what she changed is sent, so a text written elsewhere since she opened it survives.
    await saveDogEar({ ...gardenNote, text: 'Nyere tekst.' })
    await saveDogEar({ ...gardenNote, isFavorite: true }, gardenNote)
    await eventually(async () =>
      expect(await onServer(uid, 'dogEars/garden-note')).toMatchObject({ text: 'Nyere tekst.', isFavorite: true }),
    )

    await deleteDogEar(gardenNote.id)
    await eventually(async () => expect(await onServer(uid, 'dogEars/garden-note')).toBeUndefined())
  })
})

describe('the goal of a year', () => {
  it('is no longer shown when the goals are gone from the server', async () => {
    const { uid } = await signUpNew()
    await eventually(() => expect(loaded.value).toBe(true))
    await useLibrary().saveGoal(2026, 30)
    await isSaved()

    await deleteDoc(otherTab(uid).at('settings/goals'))

    await eventually(() => expect(useLibrary().goals.value).toBeNull())
  })

  it('is saved without touching the other years', async () => {
    const { uid } = await signUpNew()
    await eventually(() => expect(loaded.value).toBe(true))
    const { saveGoal } = useLibrary()

    await saveGoal(2025, 12)
    await saveGoal(2026, 30)

    await eventually(async () =>
      expect(await onServer(uid, 'settings/goals')).toStrictEqual({ goalsByYear: { '2025': 12, '2026': 30 } }),
    )
  })
})
