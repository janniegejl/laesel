import { deleteApp, getApps } from 'firebase/app'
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

afterEach(async () => {
  await Promise.all(getApps().map((app) => deleteApp(app)))
  vi.unstubAllEnvs()
  vi.doUnmock('../../src/data/firebaseConfig')
})

/** The connection in another environment, with invented projects in firebaseConfig.ts. */
async function loadIn(mode: string, projects: Record<string, object | null>) {
  vi.stubEnv('MODE', mode)
  vi.resetModules()
  vi.doMock('../../src/data/firebaseConfig', () => ({ firebaseConfig: projects }))
  return import('../../src/data/firebase')
}

const portsOf = ({ emulators: { auth, firestore } }: typeof practice | typeof checks) => ({
  auth: auth.port,
  firestore: firestore.port,
})

it('uses the ports that the emulators are started with', () => {
  expect(EMULATOR_PORTS).toEqual({ development: portsOf(practice), e2e: portsOf(checks) })
})

it.each(['qa', 'production'])('uses the project of %s there, and never the emulators', async (mode) => {
  const projectOf = (name: string) => ({ projectId: `invented-${name}`, apiKey: 'invented' })
  const loaded = await loadIn(mode, { qa: projectOf('qa'), production: projectOf('production') })
  expect(loaded.isFirebaseSetUp).toBe(true)
  const { auth, database } = loaded.connect()
  expect(auth.app.options.projectId).toBe(`invented-${mode}`)
  expect(auth.emulatorConfig).toBeNull()
  expect(database.toJSON()).toMatchObject({ settings: { host: 'firestore.googleapis.com' } })
})

it.each(['qa', 'production'])('connects to nothing while %s has no project', async (mode) => {
  const { connect, isFirebaseSetUp } = await loadIn(mode, { qa: null, production: null })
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
