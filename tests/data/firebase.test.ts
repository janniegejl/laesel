import { initializeFirestore } from 'firebase/firestore'
import { afterEach, expect, it, vi } from 'vitest'
import practice from '../../firebase.json'
import checks from '../../firebase.test.json'
import { EMULATOR_PORTS, connect } from '../../src/data/firebase'
import { firebaseConfig } from '../../src/data/firebaseConfig'

vi.mock('firebase/firestore', async (load) => {
  const original = await load<typeof import('firebase/firestore')>()
  return { ...original, initializeFirestore: vi.fn(original.initializeFirestore) }
})

afterEach(() => {
  vi.unstubAllEnvs()
})

const portsOf = ({ emulators: { auth, firestore } }: typeof practice | typeof checks) => ({
  auth: auth.port,
  firestore: firestore.port,
})

it('uses the ports that the emulators are started with', () => {
  expect(EMULATOR_PORTS).toEqual({ development: portsOf(practice), e2e: portsOf(checks) })
})

it.each(['qa', 'production'])('never uses the emulators or their project in %s', async (mode) => {
  vi.stubEnv('MODE', mode)
  vi.resetModules()
  const { connect, isFirebaseSetUp } = await import('../../src/data/firebase')
  // Change this when the Firebase projects exist and stand in firebaseConfig.ts.
  expect(isFirebaseSetUp).toBe(false)
  expect(connect).toThrow('firebaseConfig.ts')
})

/** The settings that Google sign-in could not work with. Null is a project that does not exist yet. */
const withOtherAddress = (config: Partial<Record<string, { authDomain?: string } | null>>) =>
  Object.keys(config).filter(
    (name) => config[name] && !/^[\w-]+\.firebaseapp\.com$/.test(config[name].authDomain ?? ''),
  )

it('signs in with Google from the address that the security headers in firebase.json allow', () => {
  const allowed = { authDomain: 'laesel-qa.firebaseapp.com' }
  expect(withOtherAddress({ allowed, own: { authDomain: 'laesel.dk' }, none: {}, later: null })).toEqual([
    'own',
    'none',
  ])
  expect(withOtherAddress(firebaseConfig)).toEqual([])
})

it('keeps the books in memory only, so nothing is left on a shared computer', () => {
  connect()
  const [, settings] = vi.mocked(initializeFirestore).mock.lastCall ?? []
  expect(settings?.localCache?.kind).toBe('memory')
})
