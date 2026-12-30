// Signing in and out. Every function throws an AppError, which src/texts/errors.ts has a text for.
import { FirebaseError } from 'firebase/app'
import {
  GoogleAuthProvider,
  OAuthProvider,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as signOutOfFirebase,
  type Auth,
  type AuthProvider,
} from 'firebase/auth'
import { readonly, ref, type DeepReadonly, type Ref } from 'vue'
import { AppError, type AppErrorCode } from '../logic/appError'
import type { Provider } from '../logic/signInProviders'
import { connect } from './firebase'

export interface SignedInUser {
  uid: string
  email: string
}

// Whether an e-mail address has a user is never told when signing in, so an unknown address, a wrong
// password and a blocked user are the same.
const FIREBASE_CODES: Readonly<Partial<Record<AppErrorCode, readonly string[]>>> = {
  'wrong-credentials': ['invalid-credential', 'wrong-password', 'user-not-found', 'user-disabled', 'missing-password'],
  'invalid-email': ['invalid-email', 'missing-email'],
  // The second is Google or Apple with an address that already has a user who signs in in another way.
  'email-in-use': ['email-already-in-use', 'account-exists-with-different-credential'],
  'weak-password': ['weak-password', 'password-does-not-meet-requirements'],
  'sign-up-closed': ['admin-restricted-operation'],
  'too-many-attempts': ['too-many-requests', 'quota-exceeded'],
  'popup-closed': ['popup-closed-by-user', 'cancelled-popup-request', 'user-cancelled', 'popup-blocked'],
  'way-not-open': ['operation-not-allowed'],
  offline: ['network-request-failed', 'timeout'],
}

export function toAppError(error: unknown): AppError {
  const firebaseCode = error instanceof FirebaseError ? error.code.replace('auth/', '') : ''
  const codes = Object.keys(FIREBASE_CODES) as AppErrorCode[]
  const code = codes.find((candidate) => FIREBASE_CODES[candidate]?.includes(firebaseCode)) ?? 'unknown'
  // What Firebase threw can say whether the address has a user, so it does not come along.
  return new AppError(code, code === 'wrong-credentials' ? undefined : error)
}

const user = ref<SignedInUser | null>(null)
const ready = ref(false)

function showUserOf({ currentUser }: Auth) {
  user.value = currentUser && { uid: currentUser.uid, email: currentUser.email ?? '' }
}

let isStarted = false

/** Also hears when the user signs in or out in another tab. */
function start() {
  if (isStarted) return
  isStarted = true
  const { auth } = connect()
  onAuthStateChanged(auth, () => {
    showUserOf(auth)
    ready.value = true
  })
}

/** Firebase tells about a new user a little later. The page that called has to know at once. */
async function change(work: (auth: Auth) => Promise<unknown>) {
  const { auth } = connect()
  try {
    await work(auth)
  } catch (error) {
    throw toAppError(error)
  }
  showUserOf(auth)
}

const signUp = (email: string, password: string) =>
  change((auth) => createUserWithEmailAndPassword(auth, email, password))

const signIn = (email: string, password: string) => change((auth) => signInWithEmailAndPassword(auth, email, password))

const PROVIDERS: Readonly<Record<Provider, () => AuthProvider>> = {
  google: () => new GoogleAuthProvider(),
  apple: () => {
    const apple = new OAuthProvider('apple.com')
    // The name is not used, so it is not asked for.
    apple.addScope('email')
    // Apple's window does not follow languageCode.
    apple.setCustomParameters({ locale: 'da_DK' })
    return apple
  },
}
export const newProvider = (provider: Provider): AuthProvider => PROVIDERS[provider]()

/** Call it straight from a click, or the browser blocks the window. */
const signInWith = (provider: Provider) => change((auth) => signInWithPopup(auth, newProvider(provider)))

/** What is not saved yet waits in this tab until the same user signs in again. Look at hasUnsavedChanges first. */
const signOut = () => change((auth) => signOutOfFirebase(auth))

/** Ends in the same way whether or not the address has a user. */
async function sendPasswordReset(email: string) {
  try {
    await sendPasswordResetEmail(connect().auth, email)
  } catch (error) {
    const isUnknownAddress = error instanceof FirebaseError && error.code === 'auth/user-not-found'
    if (!isUnknownAddress) throw toAppError(error)
  }
}

export interface UseAuth {
  user: DeepReadonly<Ref<SignedInUser | null>>
  /** False until it is known whether someone is signed in from the last visit. */
  ready: Readonly<Ref<boolean>>
  signUp: (email: string, password: string) => Promise<void>
  signIn: (email: string, password: string) => Promise<void>
  signInWith: (provider: Provider) => Promise<void>
  sendPasswordReset: (email: string) => Promise<void>
  signOut: () => Promise<void>
}

export function useAuth(): UseAuth {
  start()
  return { user: readonly(user), ready: readonly(ready), signUp, signIn, signInWith, sendPasswordReset, signOut }
}
