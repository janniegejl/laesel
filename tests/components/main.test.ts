import { afterEach, expect, it, vi } from 'vitest'
import { notSetUp } from '../../src/texts/errors'

vi.mock('../../src/data/firebaseConfig', async (load) => ({
  ...(await load<typeof import('../../src/data/firebaseConfig')>()),
  firebaseConfig: { qa: null, production: null },
}))

afterEach(() => {
  vi.unstubAllEnvs()
})

it('shows a calm message instead of the app while there is no Firebase project', async () => {
  vi.stubEnv('MODE', 'production')
  document.body.innerHTML = '<div id="app"></div>'
  await import('../../src/main')
  expect(document.body.textContent).toBe(notSetUp)
})
