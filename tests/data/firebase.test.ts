import { afterEach, expect, it, vi } from 'vitest'
import practice from '../../firebase.json'
import checks from '../../firebase.test.json'
import { EMULATOR_PORTS } from '../../src/data/firebase'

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
