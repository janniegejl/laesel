// First, as it says there.
import {
  isSave,
  isSignInDeletion,
  loseConnectionAfter,
  loseConnectionAt,
  stopWatching,
  watchRequests,
} from '../emulator/requests'
import { FirebaseError } from 'firebase/app'
import * as firebaseAuth from 'firebase/auth'
import { disableNetwork, doc, enableNetwork, writeBatch } from 'firebase/firestore'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { deleteAccount, signInMethods } from '../../src/data/account'
import { useAuth } from '../../src/data/auth'
import { USER_COLLECTIONS } from '../../src/data/collections'
import { useLibrary } from '../../src/data/library'
import {
  PASSWORD,
  allOnServer,
  closeClients,
  connect,
  eventually,
  onServer,
  rejectsWith,
  signUpNew,
  writeUnchecked,
} from '../emulator/clients'

// Google's window cannot be opened outside a browser. Everything around it is real.
vi.mock('firebase/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof firebaseAuth>()),
  reauthenticateWithPopup: vi.fn(),
}))

const { user, signIn, signOut } = useAuth()
const { books, dogEars, loaded, error, hasUnsavedChanges, addBook, deleteBook, finishDeleting } = useLibrary()
const withPassword = { method: 'password', password: PASSWORD } as const

/** One the app can show and one it cannot, in every collection there is, also those that come later. */
async function fill(uid: string) {
  await writeUnchecked(uid, 'books/own', { id: 'own', title: 'Fyret', status: 'want' })
  await Promise.all(USER_COLLECTIONS.map((name) => writeUnchecked(uid, `${name}/broken`, { odd: name })))
}
async function everything(uid: string): Promise<Record<string, unknown>> {
  const found = USER_COLLECTIONS.map(async (name): Promise<[string, unknown]> => [name, await allOnServer(uid, name)])
  return Object.fromEntries<unknown>(await Promise.all(found))
}
const nothing = Object.fromEntries(USER_COLLECTIONS.map((name) => [name, {}]))

let other = ''
let uid = ''
let email = ''
let before: Record<string, unknown> = {}

beforeEach(async () => {
  ;({ uid: other } = await signUpNew())
  await fill(other)
  ;({ uid, email } = await signUpNew())
  await fill(uid)
  before = await everything(uid)
  await eventually(() => expect(books.value).toHaveLength(1))
})
afterEach(async () => {
  stopWatching()
  // Whatever happened to the one, the other still has everything.
  expect(await everything(other)).toEqual(before)
})
afterAll(closeClients)

describe('deleteAccount', () => {
  it('deletes everything in every collection first, and then the sign-in', async () => {
    let atTheEnd: unknown
    watchRequests(async (url) => {
      if (isSignInDeletion(url)) atTheEnd = await everything(uid)
    })
    await deleteAccount(withPassword)
    expect(atTheEnd).toEqual(nothing)
    expect(await everything(uid)).toEqual(nothing)
    expect(user.value).toBeNull()
    expect([books.value, dogEars.value, loaded.value, error.value, hasUnsavedChanges.value]).toEqual([
      [],
      [],
      false,
      null,
      false,
    ])
    await rejectsWith(signIn(email, PASSWORD), 'wrong-credentials')
  })

  it('deletes more than fits in one go', async () => {
    const batch = writeBatch(connect().database)
    for (const id of Array.from({ length: 250 }, (_, index) => `n${index}`)) {
      batch.set(doc(connect().database, `users/${uid}/dogEars/${id}`), { id, bookId: 'own', kind: 'note' })
    }
    await batch.commit()
    await deleteAccount(withPassword)
    expect(await everything(uid)).toEqual(nothing)
  })

  it('deletes nothing after a wrong password or without a user', async () => {
    await rejectsWith(deleteAccount({ method: 'password', password: 'wrong-password' }), 'wrong-credentials')
    expect(await everything(uid)).toEqual(before)
    expect(user.value).toEqual({ uid, email })
    await signOut()
    await rejectsWith(deleteAccount(withPassword), 'signed-out')
    expect(await everything(uid)).toEqual(before)
  })

  it.each([
    ['in the middle of the data', () => loseConnectionAfter(1)],
    ['just before the sign-in is deleted', () => loseConnectionAt(isSignInDeletion)],
  ])('can be run again after an interruption %s', async (_where, interrupt) => {
    interrupt()
    await rejectsWith(deleteAccount(withPassword), 'deletion-interrupted')
    stopWatching()
    expect(await everything(uid)).not.toEqual(before)
    await signOut()
    await signIn(email, PASSWORD)
    await deleteAccount(withPassword)
    expect(await everything(uid)).toEqual(nothing)
    await rejectsWith(signIn(email, PASSWORD), 'wrong-credentials')
  })

  it('keeps the sign-in when something is added meanwhile', async () => {
    let saves = 0
    watchRequests(async (url) => {
      if (isSave(url)) saves += 1
      // The first collection has been emptied by now.
      if (isSave(url) && saves === 2) await writeUnchecked(uid, `${USER_COLLECTIONS[0]}/late`, { id: 'late' })
    })
    await rejectsWith(deleteAccount(withPassword), 'deletion-interrupted')
    expect(user.value).toEqual({ uid, email })
    await deleteAccount(withPassword)
    expect(await everything(uid)).toEqual(nothing)
  })

  it('leaves nothing to send later when a deleted book could still be brought back', async () => {
    const deleted = await deleteBook('own')
    await deleteAccount(withPassword)
    let isAsked = false
    watchRequests(() => {
      isAsked = true
    })
    await finishDeleting(deleted)
    expect([isAsked, hasUnsavedChanges.value, error.value]).toEqual([false, false, null])
    expect(await everything(uid)).toEqual(nothing)
  })

  it('waits for what this tab has not sent, so it cannot come back afterwards', async () => {
    await disableNetwork(connect().database)
    await addBook({ id: 'unsent', title: 'Bjerget', status: 'want' })
    await rejectsWith(deleteAccount(withPassword), 'unsaved-changes')
    expect(await everything(uid)).toEqual(before)
    await enableNetwork(connect().database)
    await deleteAccount(withPassword)
    expect(await onServer(uid, 'books/unsent')).toBeUndefined()
    expect(await everything(uid)).toEqual(nothing)
  })
})

describe('an account that only uses Google', () => {
  const { GoogleAuthProvider, reauthenticateWithCredential, reauthenticateWithPopup, signInWithCredential } =
    firebaseAuth
  /** The emulator takes the claims as they are. */
  const google = (name: string) =>
    GoogleAuthProvider.credential(JSON.stringify({ sub: name, email: `${name}@example.com`, email_verified: true }))
  const choose = (name: string) =>
    vi
      .mocked(reauthenticateWithPopup)
      .mockImplementation((current) => reauthenticateWithCredential(current, google(name)))

  it('is deleted after signing in with the same Google account, and only then', async () => {
    expect(signInMethods()).toEqual(['password'])
    const name = `g${crypto.randomUUID()}`
    const { user: current } = await signInWithCredential(connect().auth, google(name))
    uid = current.uid
    await fill(uid)
    expect(signInMethods()).toEqual(['google'])

    await rejectsWith(deleteAccount(withPassword), 'wrong-credentials')
    choose(`${name}x`)
    await rejectsWith(deleteAccount({ method: 'google' }), 'other-account')
    vi.mocked(reauthenticateWithPopup).mockRejectedValue(new FirebaseError('auth/popup-closed-by-user', 'Closed'))
    await rejectsWith(deleteAccount({ method: 'google' }), 'popup-closed')
    expect(await everything(uid)).toEqual(before)

    choose(name)
    await deleteAccount({ method: 'google' })
    expect(await everything(uid)).toEqual(nothing)
    expect(connect().auth.currentUser).toBeNull()
  })
})
