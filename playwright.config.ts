// The browser tests. `npm run check` builds the app for them and starts the emulators; see browser() in
// scripts/lib/code-steps.mjs. A test that fails leaves a trace in test-results/, which Git ignores.
import { defineConfig, devices } from '@playwright/test'
import { portsOf } from './scripts/lib/emulators.mjs'

const { hosting } = portsOf('firebase.test.json') as unknown as { hosting: number }

export default defineConfig({
  testDir: 'tests/browser',
  // Safe because every test makes its own user. Two, so half of the machine is free for other work.
  fullyParallel: true,
  workers: 2,
  forbidOnly: true,
  retries: 0,
  // The first question to a new database emulator takes 4 s on a busy Mac.
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: { baseURL: `http://127.0.0.1:${hosting}`, trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: devices['Desktop Chrome'] }],
})
