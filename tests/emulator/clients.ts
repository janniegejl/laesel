// The app's own connection, and others beside it: another tab, and one that may do everything.
import { setTimeout as sleep } from 'node:timers/promises'
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, type Firestore } from 'firebase/firestore'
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

/** Past the access rules, as only a mistake or another version of the app could write. Null deletes it. */
export const writeUnchecked = (uid: string, path: string, data: object | null) =>
  environment.withSecurityRulesDisabled((context) => {
    const place = doc(context.firestore() as unknown as Firestore, `users/${uid}/${path}`)
    return data ? setDoc(place, data) : deleteDoc(place)
  })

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

const setRealTimeout = globalThis.setTimeout
const WAITS = {
  /** Before the database library tries a transaction again. Chance decides how long. The round ones belong to others. */
  pauses: (ms: number) => ms >= 500 && ms < 5000 && ms % 100 !== 0,
  /** How long the app waits for changes that are not saved. tests/data/server.test.ts has the real limits. */
  saving: (ms: number) => ms === 5000,
  /** How long Firebase waits for an answer about a sign-in. */
  signIns: (ms: number) => ms === 30_000 || ms === 60_000,
  /** How long it waits for the answer to a small question. */
  short: (ms: number) => ms === 10_000,
  /** How long it waits for the answer to a batch. */
  answers: (ms: number) => ms === 120_000,
}

/** Makes only these waits short. A limit is only for work that is held back: other work could be too slow for it. */
export function shortenWaits(...names: (keyof typeof WAITS)[]) {
  vi.stubGlobal('setTimeout', (work: (...args: unknown[]) => void, ms = 0, ...args: unknown[]) =>
    setRealTimeout(work, names.some((name) => WAITS[name](ms)) ? Math.min(ms / 50, 100) : ms, ...args),
  )
}

/**
 * As shortenWaits, but only once `caught` is done. The waits that have begun by then are cut short too. Otherwise the
 * app could give up on a slow machine before it has sent the work that the test wants to hold back.
 */
export function shortenWaitsAfter(caught: Promise<void>, ...names: (keyof typeof WAITS)[]) {
  const clearRealTimeout = globalThis.clearTimeout
  const begun = new Map<unknown, () => void>()
  vi.stubGlobal('setTimeout', (work: (...args: unknown[]) => void, ms = 0, ...args: unknown[]) => {
    const timer = setRealTimeout(work, ms, ...args)
    if (names.some((name) => WAITS[name](ms))) begun.set(timer, () => work(...args))
    return timer
  })
  vi.stubGlobal('clearTimeout', (timer?: NodeJS.Timeout) => {
    begun.delete(timer)
    clearRealTimeout(timer)
  })
  void caught.then(() => {
    shortenWaits(...names)
    begun.forEach((work, timer) => {
      clearRealTimeout(timer as NodeJS.Timeout)
      work()
    })
  })
}

export const eventually = (check: () => void | Promise<void>) => vi.waitFor(check, { timeout: 40_000, interval: 20 })

/** For what must not happen: long enough for an answer that is on its way to arrive. */
export const aMoment = () => sleep(300)

/** All of them at once, with what each gives or throws. */
export const outcomesOf = async (works: Promise<unknown>[]): Promise<unknown[]> =>
  (await Promise.allSettled(works)).map((one) => (one.status === 'fulfilled' ? one.value : one.reason) as unknown)

export const rejectsWith = (work: Promise<unknown>, code: string) =>
  expect(work).rejects.toMatchObject({ name: 'AppError', code })
