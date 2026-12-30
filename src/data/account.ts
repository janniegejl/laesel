// Deleting an account with everything in it.
import {
  EmailAuthProvider,
  GoogleAuthProvider,
  deleteUser,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  type User,
} from 'firebase/auth'
import { getDocs, limit, query, writeBatch } from 'firebase/firestore/lite'
import { AppError } from '../logic/appError'
import { toAppError, useAuth } from './auth'
import { USER_COLLECTIONS } from './collections'
import { connect } from './firebase'
import { runAlone } from './running'
import {
  codeOf,
  collectionOf,
  connectToServer,
  finishAllChanges,
  send,
  waitForSavedChanges,
  within,
  type CollectionName,
} from './server'

export type Credentials = { method: 'password'; password: string } | { method: 'google' }

const METHODS: Readonly<Record<string, Credentials['method']>> = { password: 'password', 'google.com': 'google' }

/** How the user can sign in again. Someone who only uses Google has no password to give. */
export function signInMethods(): Credentials['method'][] {
  const providers = connect().auth.currentUser?.providerData ?? []
  return providers.flatMap(({ providerId }) => METHODS[providerId] ?? [])
}

/** Asks for nothing before Google's window is opened: a browser only allows one straight after a click. */
async function signInAgain(user: User, credentials: Credentials) {
  try {
    if (credentials.method === 'google') await reauthenticateWithPopup(user, new GoogleAuthProvider())
    else await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email ?? '', credentials.password))
  } catch (error) {
    if (codeOf(error) !== 'auth/user-mismatch') throw toAppError(error)
    // With a password there is only one address, and then it means that the address has no user.
    throw new AppError(credentials.method === 'google' ? 'other-account' : 'wrong-credentials')
  }
}

const AT_A_TIME = 200

/** Ends when the server says that nothing is left. Also takes documents that the app cannot read. */
async function empty(uid: string, name: CollectionName) {
  const next = () => within(getDocs(query(collectionOf(uid, name), limit(AT_A_TIME))))
  for (let found = await next(); !found.empty; found = await next()) {
    const batch = writeBatch(connectToServer())
    found.docs.forEach(({ ref }) => batch.delete(ref))
    await send(batch.commit())
  }
}

/** Something can have been added meanwhile, here or on another device. */
async function requireNothingLeft(uid: string) {
  await waitForSavedChanges()
  const left = await within(
    Promise.all(USER_COLLECTIONS.map((name) => getDocs(query(collectionOf(uid, name), limit(1))))),
  )
  if (left.some((found) => !found.empty)) throw new Error('Something was added while the account was being deleted')
}

/** Another user can have signed in meanwhile, also in another tab, and stays signed in. */
async function signOutOnly({ uid }: User) {
  const { currentUser } = connect().auth
  if (!currentUser || currentUser.uid === uid) await useAuth().signOut()
}

async function deleteEverything(credentials: Credentials) {
  const user = connect().auth.currentUser
  if (!user) throw new AppError('signed-out')
  await signInAgain(user, credentials)
  // Nothing may be sent after the deletion, and a new book on its way would come back.
  await finishAllChanges()
  try {
    for (const name of USER_COLLECTIONS) await empty(user.uid, name)
    await requireNothingLeft(user.uid)
  } catch (error) {
    throw new AppError('deletion-interrupted', error)
  }
  try {
    await deleteUser(user)
  } catch (error) {
    // The answer can be lost, and Firebase says the same of a sign-in that is gone and one with a new password.
    // Only signing in tells. Until then she must not add books that may have no user.
    await signOutOnly(user)
    throw new AppError('sign-in-unknown', error)
  }
  // Firebase tells of it a little later, and the library must let go of the books now.
  await signOutOnly(user)
}

/**
 * Deletes everything the user has, and the sign-in last. As long as that exists, an interrupted deletion can
 * be run again. Nothing is deleted before the user has signed in again. Done only when the server has said that
 * the sign-in is gone. After `sign-in-unknown` that user is signed out here.
 */
export const deleteAccount = (credentials: Credentials): Promise<void> =>
  runAlone('deletion', () => deleteEverything(credentials))
