// Deleting an account with everything in it.
import {
  EmailAuthProvider,
  OAuthProvider,
  deleteUser,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  revokeAccessToken,
  type User,
} from 'firebase/auth'
import { getDocs, limit, query, writeBatch } from 'firebase/firestore/lite'
import { AppError } from '../logic/appError'
import type { Credentials } from '../logic/signInProviders'
import { newProvider, toAppError, useAuth } from './auth'
import { USER_COLLECTIONS } from './collections'
import { connect } from './firebase'
import { dropRefusedOf } from './refusedChanges'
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

export type { Credentials }

const APPLE = 'apple.com'
const METHODS: Readonly<Record<string, Credentials['method']>> = {
  password: 'password',
  'google.com': 'google',
  [APPLE]: 'apple',
}

/** How the user can sign in again. Someone who only uses Google or Apple has no password to give. */
export function signInMethods(): Credentials['method'][] {
  const providers = connect().auth.currentUser?.providerData ?? []
  return providers.flatMap(({ providerId }) => METHODS[providerId] ?? [])
}

/**
 * Asks for nothing before the window is opened: a browser only allows one straight after a click. Gives what Apple
 * needs to forget Læsel, when it was Apple and Firebase has the key for it.
 */
async function signInAgain(user: User, credentials: Credentials): Promise<string | undefined> {
  try {
    if (credentials.method === 'password') {
      const { password } = credentials
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email ?? '', password))
      return undefined
    }
    const answer = await reauthenticateWithPopup(user, newProvider(credentials.method))
    return credentials.method === 'apple' ? OAuthProvider.credentialFromResult(answer)?.accessToken : undefined
  } catch (error) {
    if (codeOf(error) !== 'auth/user-mismatch') throw toAppError(error)
    // With a password there is only one address, and then it means that the address has no user.
    throw new AppError(credentials.method === 'password' ? 'wrong-credentials' : 'other-account')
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

/** Whether Apple has taken Læsel off her list. Never a reason to keep the account. */
async function isForgottenByApple(token: string | undefined): Promise<boolean> {
  if (!token) return false
  try {
    await within(revokeAccessToken(connect().auth, token), 'short')
    return true
  } catch {
    return false
  }
}

export interface AccountDeletion {
  /** Apple may still show Læsel among the places where she signs in. Only she can take it away then. */
  staysAtApple: boolean
}

async function deleteEverything(credentials: Credentials): Promise<AccountDeletion> {
  const user = connect().auth.currentUser
  if (!user) throw new AppError('signed-out')
  const usesApple = user.providerData.some(({ providerId }) => providerId === APPLE)
  const appleToken = await signInAgain(user, credentials)
  // Nothing may be sent after the deletion, and a new book on its way would come back.
  await finishAllChanges()
  try {
    for (const name of USER_COLLECTIONS) await empty(user.uid, name)
    await requireNothingLeft(user.uid)
  } catch (error) {
    throw new AppError('deletion-interrupted', error)
  }
  // It needs the sign-in, so it comes before that is deleted.
  const staysAtApple = usesApple && !(await isForgottenByApple(appleToken))
  dropRefusedOf(user.uid)
  try {
    await deleteUser(user)
  } catch (error) {
    // The answer can be lost, and Firebase says the same of a sign-in that is gone and one with a new password.
    // Only signing in tells. Until then she must not add books that may have no user.
    // Another user can have signed in meanwhile, also in another tab, and stays signed in.
    if (connect().auth.currentUser?.uid === user.uid) await useAuth().signOut()
    throw new AppError('sign-in-unknown', error)
  }
  return { staysAtApple }
}

/**
 * Deletes everything the user has, and the sign-in last. As long as that exists, an interrupted deletion can
 * be run again. Nothing is deleted before the user has signed in again. Done only when the server has said that
 * the sign-in is gone. After `sign-in-unknown` that user is signed out here.
 */
export const deleteAccount = (credentials: Credentials): Promise<AccountDeletion> =>
  runAlone('deletion', () => deleteEverything(credentials))
