// Questions straight to the server, for moving a whole library in or out and for deleting it.
//
// The rest of the app uses the ordinary database library, which shows a change before it is sent. It even
// answers getDocsFromServer from what is in memory: a deletion that is still on its way counts as done
// there. Its writes also wait in a queue without a connection, and can be sent much later. The lite library
// has no memory and no queue: what it says is what the server has, and without a connection it fails.
import { FirebaseError } from 'firebase/app'
import { waitForPendingWrites } from 'firebase/firestore'
import {
  collection,
  connectFirestoreEmulator,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  setLogLevel,
  type DocumentReference,
  type Firestore,
} from 'firebase/firestore/lite'
import { AppError } from '../logic/appError'
import type { StoredDocument } from '../logic/backup'
import { USER_COLLECTIONS } from './collections'
import { EMULATOR_PORTS, connect } from './firebase'
import { useLibrary } from './library'

export type CollectionName = (typeof USER_COLLECTIONS)[number]

let server: Firestore | undefined

function open(): Firestore {
  // Everything that goes wrong is also thrown. In the console it would come with the user's books.
  setLogLevel('silent')
  const database = getFirestore(connect().auth.app)
  // Written out, so the build leaves it out for real users. See firebase.ts.
  if (import.meta.env.MODE === 'development' || import.meta.env.MODE === 'e2e') {
    connectFirestoreEmulator(database, '127.0.0.1', EMULATOR_PORTS[import.meta.env.MODE].firestore)
  }
  return database
}

/** With the same sign-in as the rest of the app. */
export function connectToServer(): Firestore {
  server ??= open()
  return server
}

export const collectionOf = (uid: string, name: CollectionName) => collection(connectToServer(), 'users', uid, name)

/** `path` is the collection and the name of the document. */
export const placeOf = (uid: string, path: string): DocumentReference => doc(connectToServer(), `users/${uid}/${path}`)

const SECONDS = {
  /** Changes made a moment ago. With a connection they are saved at once. */
  saving: 5,
  /** A small question. Without an answer by then, there is no connection to speak of. */
  short: 10,
  /** Up to 8 MB over a slow connection. */
  long: 120,
}

/** The library waits for an answer without any limit. */
export async function within<Answer>(work: Promise<Answer>, limit: keyof typeof SECONDS = 'long'): Promise<Answer> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const tooLate = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new AppError('offline')), SECONDS[limit] * 1000)
  })
  try {
    return await Promise.race([work, tooLate])
  } finally {
    clearTimeout(timer)
  }
}

export const codeOf = (error: unknown) => (error instanceof FirebaseError ? error.code : '')

/** The lite library says "unknown" when there was no answer at all. */
const NO_ANSWER = ['unknown', 'unavailable', 'deadline-exceeded']

export function toServerError(error: unknown): AppError {
  if (error instanceof AppError) return error
  return new AppError(NO_ANSWER.includes(codeOf(error)) ? 'offline' : 'unknown', error)
}

export function requireUid(): string {
  const { currentUser } = connect().auth
  if (!currentUser) throw new AppError('signed-out')
  return currentUser.uid
}

/** Everything the user has on the server, whatever it looks like. */
export async function readEverything(uid: string): Promise<StoredDocument[]> {
  try {
    // So a missing connection is told at once, and not after the time a whole library may take.
    await within(getDoc(placeOf(uid, 'settings/goals')), 'short')
    const collections = USER_COLLECTIONS.map(async (name) => {
      const { docs } = await getDocs(collectionOf(uid, name))
      return docs.map((document) => ({ collection: name, id: document.id, data: document.data() }))
    })
    return (await within(Promise.all(collections))).flat()
  } catch (error) {
    throw toServerError(error)
  }
}

/** Changes made in this tab are sent first. Otherwise they would be missed, or arrive after a deletion. */
export async function waitForSavedChanges(): Promise<void> {
  try {
    await within(waitForPendingWrites(connect().database), 'saving')
  } catch (error) {
    throw new AppError('unsaved-changes', error)
  }
}

/**
 * Also ends the time in which a deleted book can be brought back. Otherwise an import would take the book for
 * one that is there, and it would be gone a moment later.
 */
export async function finishAllChanges(): Promise<void> {
  await useLibrary().finishWaitingDeletes()
  await waitForSavedChanges()
}
