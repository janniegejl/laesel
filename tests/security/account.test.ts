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
import { setTimeout as sleep } from 'node:timers/promises'
import { FirebaseError } from 'firebase/app'
import * as firebaseAuth from 'firebase/auth'
import { disableNetwork, doc, enableNetwork, writeBatch } from 'firebase/firestore'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useBookDeletion } from '../../src/composables/useBookDeletion'
import { useToast } from '../../src/composables/useToast'
import { deleteAccount, signInMethods } from '../../src/data/account'
import { useAuth } from '../../src/data/auth'
import { planImport, runImport } from '../../src/data/copy'
import { USER_COLLECTIONS } from '../../src/data/collections'
import { useLibrary } from '../../src/data/library'
import { running } from '../../src/data/running'
import {
  PASSWORD,
  allOnServer,
  closeClients,
  connect,
  eventually,
  onServer,
  outcomesOf,
  rejectsWith,
  shortenWaits,
  shortenWaitsAfter,
  signUpNew,
  writeUnchecked,
} from '../emulator/clients'

// The windows of Google and Apple cannot be opened outside a browser, and the emulator cannot take back what Apple has
// given. Everything around it is real.
vi.mock('firebase/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof firebaseAuth>()),
  reauthenticateWithPopup: vi.fn(),
  revokeAccessToken: vi.fn(),
}))

const { user, signIn, signOut } = useAuth()
const {
  books,
  dogEars,
  loaded,
  error,
  hasUnsavedChanges,
  addBook,
  updateBook,
  deleteBook,
  finishDeleting,
  refusedChanges,
  hasRefusedChanges,
} = useLibrary()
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
async function askAboutSignIn(what: 'update' | 'delete', changes = {}) {
  const { auth } = connect()
  const idToken = await auth.currentUser?.getIdToken()
  const { ok } = await fetch(
    `http://127.0.0.1:${auth.emulatorConfig?.port}/identitytoolkit.googleapis.com/v1/accounts:${what}?key=x`,
    { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ idToken, ...changes }) },
  )
  expect(ok).toBe(true)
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
    ['in the middle of the data', () => loseConnectionAfter(1), 'deletion-interrupted'],
    ['just before the sign-in is deleted', () => loseConnectionAt(isSignInDeletion), 'sign-in-unknown'],
  ])('can be run again after an interruption %s', async (_where, interrupt, code) => {
    interrupt()
    await rejectsWith(deleteAccount(withPassword), code)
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
    const { release } = holdFirstSave()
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
    const { release, caught } = holdFirstSave()
    shortenWaitsAfter(caught, 'answers', 'saving')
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

  describe('never says that it is done on a guess', () => {
    // The data is gone. She is signed out here, so she can try to sign in as the message says.
    const isUnknown = async () => {
      await rejectsWith(deleteAccount(withPassword), 'sign-in-unknown')
      expect([user.value, books.value]).toEqual([null, []])
      expect(await everything(uid)).toEqual(nothing)
      stopWatching()
    }

    it('when the answer is lost', async () => {
      loseAnswer(isSignInDeletion)
      await isUnknown()
      await rejectsWith(signIn(email, PASSWORD), 'wrong-credentials')
    })

    it('when there is never an answer', async () => {
      shortenWaits('signIns')
      watchRequests((url) => (isSignInDeletion(url) ? new Promise(() => {}) : undefined))
      await isUnknown()
      await signIn(email, PASSWORD)
    })

    it('when the password was changed elsewhere', async () => {
      watchRequests(async (url) => {
        if (!isSignInDeletion(url)) return
        // Firebase looks at whole seconds.
        await sleep(1100)
        await askAboutSignIn('update', { password: 'another-password' })
      })
      await isUnknown()
      await signIn(email, 'another-password')
      await deleteAccount({ method: 'password', password: 'another-password' })
      await rejectsWith(signIn(email, 'another-password'), 'wrong-credentials')
    })

    it('and leaves another user who has signed in meanwhile signed in', async () => {
      const { uid: another, email: address } = await signUpNew()
      await signIn(email, PASSWORD)
      watchRequests(async (url) => {
        if (!isSignInDeletion(url)) return
        await signIn(address, PASSWORD)
        throw new TypeError('fetch failed')
      })
      await rejectsWith(deleteAccount(withPassword), 'sign-in-unknown')
      expect([user.value?.uid, connect().auth.currentUser?.uid]).toEqual([another, another])
      expect(await everything(uid)).toEqual(nothing)
    })

    it('when an earlier attempt came that far, and a book was added since', async () => {
      loseConnectionAt(isSignInDeletion)
      await isUnknown()
      await signIn(email, PASSWORD)
      await addBook({ id: 'new', title: 'Bjerget', status: 'want' })
      await eventually(async () => expect(await onServer(uid, 'books/new')).toBeDefined())
      await sleep(1100)
      await askAboutSignIn('update', { password: 'another-password' })
      await rejectsWith(deleteAccount(withPassword), 'wrong-credentials')
      expect(await onServer(uid, 'books/new')).toBeDefined()
    })
  })

  it('lets nothing be changed in this tab until it is over', async () => {
    let lists = 0
    let tries: Promise<unknown[]> | undefined
    const change = () => [
      addBook({ id: 'late', title: 'Bjerget', status: 'want' }),
      updateBook('own', { rating: 4 }),
      deleteBook('own'),
    ]
    watchRequests((url) => {
      if (isList(url)) lists += 1
      // The last look at the collections has begun.
      if (lists <= 2 * USER_COLLECTIONS.length) return
      tries ??= outcomesOf(change())
    })
    await deleteAccount(withPassword)
    expect(await tries).toMatchObject(Array.from({ length: 3 }, () => ({ code: 'deletion-running' })))
    expect(await everything(uid)).toEqual(nothing)
    expect(hasUnsavedChanges.value).toBe(false)
  })

  it('opens the library again when it was stopped', async () => {
    const deletion = deleteAccount({ method: 'password', password: 'wrong-password' })
    expect(running.value).toBe('deletion')
    await rejectsWith(updateBook('own', { rating: 4 }), 'deletion-running')
    await rejectsWith(deletion, 'wrong-credentials')
    expect(running.value).toBeNull()
    await updateBook('own', { rating: 4 })
    expect(books.value).toMatchObject([{ id: 'own', rating: 4 }])
    await eventually(() => expect(hasUnsavedChanges.value).toBe(false))
  })

  it('keeps a book that is taken back while it runs, when it stops', async () => {
    const toast = useToast()
    const [book] = books.value
    if (!book) throw new Error('There is no book')
    const onRestored = vi.fn()
    await useBookDeletion(toast).remove(book, 0, { onHidden: () => undefined, onRestored })
    expect(books.value).toEqual([])
    const deletion = deleteAccount({ method: 'password', password: 'wrong-password' })
    toast.undo()
    await rejectsWith(deletion, 'wrong-credentials')
    expect([books.value, toast.message.value]).toEqual([[book], ''])
    expect(onRestored).toHaveBeenCalledOnce()
    // An import first deletes for good what is still waiting for it.
    await runImport(await planImport(copyOf(1)), () => undefined)
    expect(await onServer(uid, 'books/own')).toBeDefined()
  })

  it('does not blame the choice of account when the sign-in was removed elsewhere', async () => {
    await askAboutSignIn('delete')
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

  it('leaves nothing in this tab of what was refused, but keeps it when the deletion stops', async () => {
    await disableNetwork(connect().database)
    await updateBook('own', { review: 'Kun min.' })
    // Another device has deleted the book.
    await writeUnchecked(uid, 'books/own', null)
    await enableNetwork(connect().database)
    await eventually(() => expect(refusedChanges.value).toMatchObject([{ changes: { review: 'Kun min.' } }]))
    await rejectsWith(deleteAccount({ method: 'password', password: 'wrong-password' }), 'wrong-credentials')
    expect(hasRefusedChanges.value).toBe(true)
    await deleteAccount(withPassword)
    expect(hasRefusedChanges.value).toBe(false)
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

describe('an account that uses Apple', () => {
  const {
    OAuthProvider,
    linkWithCredential,
    reauthenticateWithCredential,
    reauthenticateWithPopup,
    revokeAccessToken,
  } = firebaseAuth
  const apple = (sub: string) =>
    new OAuthProvider('apple.com').credential({
      idToken: JSON.stringify({ sub, email: `${sub}@privaterelay.appleid.com`, email_verified: true }),
      accessToken: 'made-up-token',
    })
  const signUpWithApple = async () => {
    const sub = `a${crypto.randomUUID()}`
    const { user: current } = await firebaseAuth.signInWithCredential(connect().auth, apple(sub))
    uid = current.uid
    await fill(uid)
    vi.mocked(reauthenticateWithPopup).mockImplementation((someone) =>
      reauthenticateWithCredential(someone, apple(sub)),
    )
  }

  it('asks Apple to forget Læsel after the data is gone and before the sign-in is', async () => {
    await signUpWithApple()
    expect(signInMethods()).toEqual(['apple'])
    let left: unknown
    vi.mocked(revokeAccessToken).mockImplementation(async () => {
      left = [await everything(uid), connect().auth.currentUser?.uid]
    })
    expect(await deleteAccount({ method: 'apple' })).toEqual({ staysAtApple: false })
    expect(vi.mocked(revokeAccessToken).mock.lastCall?.[1]).toBe('made-up-token')
    expect(left).toEqual([nothing, uid])
    expect(connect().auth.currentUser).toBeNull()
  })

  it.each([
    ['says no', () => Promise.reject(new FirebaseError('auth/operation-not-allowed', 'No key'))],
    ['never answers', () => new Promise<void>(() => {})],
  ])('is deleted all the same when Apple %s, which is told', async (_, answer) => {
    await signUpWithApple()
    shortenWaits('short')
    vi.mocked(revokeAccessToken).mockImplementation(answer)
    expect(await deleteAccount({ method: 'apple' })).toEqual({ staysAtApple: true })
    expect(await everything(uid)).toEqual(nothing)
    expect(connect().auth.currentUser).toBeNull()
  })

  it('can be deleted with the password too, and then Apple is not asked', async () => {
    const { currentUser } = connect().auth
    if (!currentUser) throw new Error('Nobody is signed in')
    await linkWithCredential(currentUser, apple(crypto.randomUUID()))
    expect(signInMethods()).toEqual(['password', 'apple'])
    vi.mocked(revokeAccessToken).mockClear()
    expect(await deleteAccount(withPassword)).toEqual({ staysAtApple: true })
    expect(revokeAccessToken).not.toHaveBeenCalled()
    expect(await everything(uid)).toEqual(nothing)
  })
})
