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
import {
  codeOf,
  collectionOf,
  connectToServer,
  finishAllChanges,
  runAlone,
  send,
  waitForAnswers,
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

/** The user whose data is all gone, so only the sign-in was left when the server was last asked. */
let emptied: string | undefined

/** The answer to the last step can be lost. Then only the server knows whether the sign-in is gone. */
async function isAllGone(user: User): Promise<boolean> {
  if (emptied !== user.uid) return false
  try {
    await within(user.reload(), 'short')
    return false
  } catch (error) {
    return ['auth/user-token-expired', 'auth/user-not-found'].includes(codeOf(error))
  }
}

async function deleteData(user: User) {
  // She can have gone on using the account since an attempt that was interrupted at the end.
  emptied = undefined
  // Nothing may be sent after the deletion, and a new book on its way would come back.
  await finishAllChanges()
  await waitForAnswers()
  try {
    for (const name of USER_COLLECTIONS) await empty(user.uid, name)
    await requireNothingLeft(user.uid)
  } catch (error) {
    throw new AppError('deletion-interrupted', error)
  }
  emptied = user.uid
}

async function deleteEverything(credentials: Credentials) {
  const user = connect().auth.currentUser
  if (!user) throw new AppError('signed-out')
  try {
    await signInAgain(user, credentials)
    await deleteData(user)
    await deleteUser(user).catch((error: unknown) => {
      throw new AppError('deletion-interrupted', error)
    })
  } catch (error) {
    if (!(await isAllGone(user))) throw error
  }
  // Firebase tells of it a little later, and the library must let go of the books now.
  await useAuth().signOut()
}

/**
 * Deletes everything the user has, and the sign-in last. As long as that exists, an interrupted deletion can
 * be run again. Nothing is deleted before the user has signed in again. Refuses at once during an import.
 */
export const deleteAccount = (credentials: Credentials): Promise<void> =>
  runAlone('deletion', () => deleteEverything(credentials))
