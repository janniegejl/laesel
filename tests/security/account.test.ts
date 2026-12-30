// First, as it says there.
import {
  holdFirstSave,
  isList,
  isSignInDeletion,
  loseAnswer,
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
import { planImport, runImport } from '../../src/data/copy'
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
  shortenWaits,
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
const copyOf = (count: number) => {
  const books = Array.from({ length: count }, (_, index) => ({ id: `n${index}`, title: 'Bjerget', status: 'read' }))
  return JSON.stringify({ eeyorear: 1, gemt: '2026-12-29', books, ears: [] })
}
/** As from another device. */
async function removeSignIn() {
  const { auth } = connect()
  const idToken = await auth.currentUser?.getIdToken()
  const removed = await fetch(
    `http://127.0.0.1:${auth.emulatorConfig?.port}/identitytoolkit.googleapis.com/v1/accounts:delete?key=x`,
    { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ idToken }) },
  )
  expect(removed.ok).toBe(true)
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
  vi.unstubAllGlobals()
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

  it.each(USER_COLLECTIONS)('keeps the sign-in when something is added to %s at the last moment', async (name) => {
    let lists = 0
    let late: Promise<void> | undefined
    watchRequests(async (url) => {
      if (isList(url)) lists += 1
      // Each collection has been asked for twice by now, and was empty the second time.
      if (lists <= 2 * USER_COLLECTIONS.length) return
      late ??= writeUnchecked(uid, `${name}/late`, { id: 'late' })
      await late
    })
    await rejectsWith(deleteAccount(withPassword), 'deletion-interrupted')
    expect(user.value).toEqual({ uid, email })
    await deleteAccount(withPassword)
    expect(await everything(uid)).toEqual(nothing)
  })

  it('is refused at once while an import is running, and the other way round', async () => {
    const plan = await planImport(copyOf(5))
    const release = holdFirstSave()
    const running = runImport(plan, () => undefined)
    // Before the password is looked at.
    await rejectsWith(deleteAccount({ method: 'password', password: 'wrong-password' }), 'import-running')
    release()
    expect(await running).toMatchObject({ saved: 5 })
    expect(user.value).toEqual({ uid, email })

    const next = await planImport(copyOf(6))
    const deletion = deleteAccount(withPassword)
    await rejectsWith(
      runImport(next, () => undefined),
      'deletion-running',
    )
    await rejectsWith(deleteAccount(withPassword), 'deletion-running')
    await deletion
    expect(await everything(uid)).toEqual(nothing)
  })

  it('deletes nothing as long as a batch the import gave up on can still arrive', async () => {
    const plan = await planImport(copyOf(5))
    shortenWaits('answers', 'saving')
    const release = holdFirstSave()
    await rejectsWith(
      runImport(plan, () => undefined),
      'import-interrupted',
    )
    await rejectsWith(deleteAccount(withPassword), 'unsaved-changes')
    expect(await everything(uid)).toEqual(before)
    vi.unstubAllGlobals()
    release()
    await eventually(async () => expect(Object.keys(await allOnServer(uid, 'books'))).toHaveLength(7))
    await deleteAccount(withPassword)
    expect(await everything(uid)).toEqual(nothing)
  })

  it('is done when the sign-in is gone, also when the answer was lost', async () => {
    loseAnswer(isSignInDeletion)
    await deleteAccount(withPassword)
    expect([user.value, connect().auth.currentUser]).toEqual([null, null])
    expect(await everything(uid)).toEqual(nothing)
  })

  it('finds out the next time when the connection was lost with the last answer', async () => {
    loseAnswer(isSignInDeletion, { isGoneAfter: true })
    await rejectsWith(deleteAccount(withPassword), 'deletion-interrupted')
    stopWatching()
    await deleteAccount(withPassword)
    expect([user.value, connect().auth.currentUser]).toEqual([null, null])
  })

  it('does not trust an earlier attempt when something was added since', async () => {
    loseConnectionAt(isSignInDeletion)
    await rejectsWith(deleteAccount(withPassword), 'deletion-interrupted')
    stopWatching()
    await writeUnchecked(uid, 'books/new', { id: 'new', title: 'Bjerget', status: 'want' })
    // The sign-in is removed elsewhere before the data can be deleted.
    let isRemoved = false
    watchRequests(async (url) => {
      if (!isList(url) || isRemoved) return
      isRemoved = true
      await removeSignIn()
      throw new TypeError('fetch failed')
    })
    await rejectsWith(deleteAccount(withPassword), 'deletion-interrupted')
    expect(await onServer(uid, 'books/new')).toBeDefined()
  })

  it('does not say that it is done when the sign-in was removed by others and the data is still there', async () => {
    await removeSignIn()
    // And not that she chose another account, which only Google's window lets her do.
    await rejectsWith(deleteAccount(withPassword), 'wrong-credentials')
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
    shortenWaits('saving')
    await disableNetwork(connect().database)
    await addBook({ id: 'unsent', title: 'Bjerget', status: 'want' })
    await rejectsWith(deleteAccount(withPassword), 'unsaved-changes')
    expect(await everything(uid)).toEqual(before)
    await enableNetwork(connect().database)
    vi.unstubAllGlobals()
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
