// The two Firebase projects of the app, one for QA and one for real users. Null until the project exists.
// The web key in here is public by design: every visitor gets it, and firestore.rules protects the data.
import type { FirebaseOptions } from 'firebase/app'
import type { Provider } from '../logic/signInProviders'
import type { Environment } from './environmentNames'

export const firebaseConfig: Readonly<Record<'qa' | 'production', FirebaseOptions | null>> = {
  qa: null,
  production: null,
}

/**
 * The ways to sign in besides e-mail and password, which is always there. Write one here when it is switched on in the
 * Firebase project of that environment, and not before: the page shows a button for each. Apple needs a paid
 * membership of the Apple Developer Program.
 */
export const signInProvidersOf: Readonly<Record<Environment, readonly Provider[]>> = {
  development: ['google', 'apple'],
  e2e: ['google', 'apple'],
  qa: ['google'],
  production: ['google'],
}
