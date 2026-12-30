// The two Firebase projects of the app, one for QA and one for real users. Null until the project exists.
// The web key in here is public by design: every visitor gets it, and firestore.rules protects the data.
import type { FirebaseOptions } from 'firebase/app'
import type { Provider } from '../logic/signInProviders'
import type { Environment } from './environmentNames'

export const firebaseConfig: Readonly<Record<'qa' | 'production', FirebaseOptions | null>> = {
  qa: {
    apiKey: 'AIzaSyBhhMj4WlfHMMUAZeRa3Ghuq7IVxV5SbBo',
    authDomain: 'laesel-qa.firebaseapp.com',
    projectId: 'laesel-qa',
    appId: '1:600967361682:web:c09316189074195872224b',
    messagingSenderId: '600967361682',
  },
  production: {
    apiKey: 'AIzaSyBBRV97Xxgm7hQ1fVWz2No5y1UjDn5OmJE',
    authDomain: 'laesel.firebaseapp.com',
    projectId: 'laesel',
    appId: '1:1008741500248:web:1c83f09ecc5e401ad3912d',
    messagingSenderId: '1008741500248',
  },
}

/**
 * Where each app is, such as https://laesel-qa.web.app. It is not always the name of the project, so this is the one
 * place to read it. The app does not use it, but a deploy stops if it is not the address that was published to.
 */
export const addressOf: Readonly<Record<'qa' | 'production', string | null>> = {
  qa: 'https://laesel-qa.web.app',
  production: 'https://laesel.web.app',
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
