// The app's own connection, and others beside it: another tab, and one that may do everything.
import { setTimeout as sleep } from 'node:timers/promises'
import { collection, doc, getDoc, getDocs, setDoc, type Firestore } from 'firebase/firestore'
import { expect, vi } from 'vitest'
import { useAuth } from '../../src/data/auth'
import { openDatabase } from '../rules/database'

export { connect } from '../../src/data/firebase'

export const PASSWORD = 'only-for-this-test'

/** Creates a new user and signs in as that user, straight from the one before. */
export async function signUpNew() {
  const email = `${crypto.randomUUID()}@example.com`
  await useAuth().signUp(email, PASSWORD)
  return { email, uid: useAuth().user.value?.uid ?? '' }
}

const environment = await openDatabase()
export const closeClients = () => environment.cleanup()

/** The same user in another tab or on another device. The access rules apply. */
export function otherTab(uid: string) {
  const database = environment.authenticatedContext(uid).firestore() as unknown as Firestore
  return { at: (path: string) => doc(database, `users/${uid}/${path}`) }
}

/** Past the access rules, as only a mistake or an older version of the app could write. */
export const writeUnchecked = (uid: string, path: string, data: object) =>
  environment.withSecurityRulesDisabled((context) =>
    setDoc(doc(context.firestore() as unknown as Firestore, `users/${uid}/${path}`), data),
  )

/** What the server has, whatever the app shows. */
export async function onServer(uid: string, path: string): Promise<unknown> {
  let data: unknown
  await environment.withSecurityRulesDisabled(async (context) => {
    const found = await getDoc(doc(context.firestore() as unknown as Firestore, `users/${uid}/${path}`))
    data = found.data()
  })
  return data
}

/** Every document in one of the user's collections on the server, by its name. */
export async function allOnServer(uid: string, name: string): Promise<Record<string, unknown>> {
  let found: Record<string, unknown> = {}
  await environment.withSecurityRulesDisabled(async (context) => {
    const { docs } = await getDocs(collection(context.firestore() as unknown as Firestore, `users/${uid}/${name}`))
    found = Object.fromEntries(docs.map((document) => [document.id, document.data()]))
  })
  return found
}

export const eventually = (check: () => void | Promise<void>) => vi.waitFor(check, { timeout: 15_000, interval: 20 })

/** For what must not happen: long enough for an answer that is on its way to arrive. */
export const aMoment = () => sleep(300)

export const rejectsWith = (work: Promise<unknown>, code: string) =>
  expect(work).rejects.toMatchObject({ name: 'AppError', code })
