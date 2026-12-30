// The connection to Firebase. Only the other files in src/data/ use it.
import { initializeApp, type FirebaseOptions } from 'firebase/app'
import { connectAuthEmulator, getAuth, type Auth } from 'firebase/auth'
import { connectFirestoreEmulator, initializeFirestore, memoryLocalCache, type Firestore } from 'firebase/firestore'
import { firebaseConfig } from './firebaseConfig'

/** The same ports as in firebase.json and firebase.test.json. */
export const EMULATOR_PORTS = {
  development: { auth: 9110, firestore: 8110 },
  e2e: { auth: 9210, firestore: 8210 },
} as const

// The conditions with MODE are written out each time, so the build can see that they are false for real
// users and leave the emulators out. With `environment` or a shared constant they could come along.
function findProject(): FirebaseOptions | null {
  if (import.meta.env.MODE === 'development' || import.meta.env.MODE === 'e2e') {
    // The emulators take any key. The address is only asked for, never used.
    return { projectId: 'demo-laesel', apiKey: 'emulator', authDomain: '127.0.0.1' }
  }
  return import.meta.env.MODE === 'qa' ? firebaseConfig.qa : firebaseConfig.production
}

const project = findProject()

/** False until the Firebase project of this environment exists. Then nothing else in src/data/ can be used. */
export const isFirebaseSetUp = project !== null

export interface Connection {
  auth: Auth
  database: Firestore
}

function open(): Connection {
  if (!project) throw new Error('There is no Firebase project for this environment in firebaseConfig.ts.')
  const app = initializeApp(project)
  const auth = getAuth(app)
  // Decides the language of the e-mail about a new password.
  auth.languageCode = 'da'
  // Only in memory: on a shared computer nothing may be left behind after signing out.
  const database = initializeFirestore(app, { localCache: memoryLocalCache() })
  if (import.meta.env.MODE === 'development' || import.meta.env.MODE === 'e2e') {
    const ports = EMULATOR_PORTS[import.meta.env.MODE]
    connectAuthEmulator(auth, `http://127.0.0.1:${ports.auth}`, { disableWarnings: true })
    connectFirestoreEmulator(database, '127.0.0.1', ports.firestore)
    // scripts/checks/build-output.mjs looks for this text in the app for real users.
    console.info('laesel-emulator-enabled')
  }
  return { auth, database }
}

let connection: Connection | undefined

/** Opened the first time it is asked for, so a file can be imported without a project. */
export function connect(): Connection {
  connection ??= open()
  return connection
}
