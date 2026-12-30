// How long the library waits for the server before it says so. With an imitation of Firestore, so no test waits.
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

type Listener = (snapshot: object) => void
const { listeners, broken } = vi.hoisted(() => ({
  listeners: new Map<string, Listener>(),
  broken: { isBroken: false },
}))
vi.mock('firebase/firestore', () => ({
  collection: (_: unknown, __: string, ___: string, name: string) => name,
  onSnapshot: (name: string, _: unknown, listener: Listener) => {
    if (broken.isBroken) throw new Error('Firestore has been terminated')
    listeners.set(name, listener)
    return () => listeners.delete(name)
  },
}))
vi.mock('../../src/data/firebase', () => ({ connect: () => ({ database: {} }) }))
vi.mock('../../src/data/auth', async () => {
  const { ref } = await import('vue')
  const user = ref<{ uid: string } | null>(null)
  return { useAuth: () => ({ user }) }
})
const { useLibrary } = await import('../../src/data/library')
const { useAuth } = await import('../../src/data/auth')
const { user } = useAuth() as unknown as { user: { value: { uid: string } | null } }
const { error, loaded } = useLibrary()

const answer = (name: string, fromCache: boolean) =>
  listeners.get(name)?.({ docs: [], size: 0, docChanges: () => [], metadata: { fromCache } })
const missing = () => (error.value ?? []).map((problem) => ('collection' in problem ? problem.collection : ''))

beforeEach(() => {
  vi.useFakeTimers()
  user.value = { uid: 'anna' }
})
afterEach(() => {
  user.value = null
  vi.useRealTimers()
})

it('says so after 8 seconds when nothing at all has been heard, and takes it back when the answer comes', () => {
  vi.advanceTimersByTime(7900)
  expect(missing()).toEqual([])
  vi.advanceTimersByTime(100)
  expect(missing()).toEqual(['books', 'dogEars'])
  answer('books', false)
  expect(missing()).toEqual(['dogEars'])
  answer('dogEars', false)
  expect([missing(), loaded.value]).toEqual([[], true])
})

it('says so 2 seconds after Firestore has only shown what it had itself, however often it does', () => {
  answer('books', false)
  vi.advanceTimersByTime(1000)
  answer('dogEars', true)
  vi.advanceTimersByTime(1500)
  answer('dogEars', true)
  expect(missing()).toEqual([])
  vi.advanceTimersByTime(500)
  expect(missing()).toEqual(['dogEars'])
})

it('says nothing when everything has come, also after a pause in the connection', () => {
  answer('books', false)
  answer('dogEars', false)
  answer('books', true)
  vi.advanceTimersByTime(60_000)
  expect(missing()).toEqual([])
})

it('stops waiting for a user who is signed out', () => {
  vi.advanceTimersByTime(5000)
  user.value = { uid: 'bo' }
  vi.advanceTimersByTime(5000)
  expect(missing()).toEqual([])
  vi.advanceTimersByTime(3000)
  expect(missing()).toEqual(['books', 'dogEars'])
})

it('keeps no clock running for the next user when Firestore has broken down', () => {
  user.value = null
  broken.isBroken = true
  user.value = { uid: 'anna' }
  expect(missing()).toEqual(['books', 'dogEars'])
  broken.isBroken = false
  vi.advanceTimersByTime(5000)
  user.value = { uid: 'bo' }
  vi.advanceTimersByTime(5000)
  expect(missing()).toEqual([])
})
