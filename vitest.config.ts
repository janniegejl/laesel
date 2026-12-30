import vue from '@vitejs/plugin-vue'
import { configDefaults, defineConfig } from 'vitest/config'

// These need the emulators, so they only run through scripts/with-emulators.mjs.
const withEmulators = ['tests/rules/**', 'tests/security/**', 'tests/emulator/**']
// These try the check program itself, so only the full check runs them, and only when it has changed.
const checkProgram = 'tests/scripts/**'
// These show components, which needs an imitation of a browser.
const components = 'tests/components/**'
const allTests = '**/*.{test,spec}.?(c|m)[jt]s?(x)'

export default defineConfig({
  plugins: [vue()],
  test: {
    allowOnly: false,
    // Many tests start other programs, which takes longer on a busy or small machine.
    testTimeout: 30_000,
    // Together with the two workers from scripts/check.mjs this leaves half of the machine free.
    maxConcurrency: 2,
    // Tests that read files are not found by following imports.
    forceRerunTriggers: [
      ...configDefaults.forceRerunTriggers,
      '**/src/design/**',
      '**/tsconfig*.json',
      '**/package-lock.json',
    ],
    coverage: {
      provider: 'v8',
      include: ['src/logic/**', 'src/data/**'],
      reporter: ['text-summary'],
      thresholds: { statements: 80, branches: 80, functions: 80, lines: 80 },
    },
    // The mode must stand on each project: Vitest does not pass it on, and its own, "test", is unknown to
    // src/data/environment.ts. A project that uses emulators must have e2e. With development the app would
    // connect to the practice database that is open on this machine.
    projects: [
      {
        extends: true,
        mode: 'development',
        test: {
          name: 'unit',
          include: [allTests],
          exclude: [
            ...configDefaults.exclude,
            'tests/fixtures/**',
            'tests/browser/**',
            components,
            checkProgram,
            ...withEmulators,
          ],
        },
      },
      {
        extends: true,
        mode: 'development',
        test: { name: 'components', environment: 'happy-dom', include: [`${components}/${allTests}`] },
      },
      {
        extends: true,
        mode: 'e2e',
        test: { name: 'scripts', include: [`${checkProgram}/${allTests}`] },
      },
      {
        extends: true,
        mode: 'e2e',
        // The tests share one database, so they take turns.
        test: {
          name: 'emulator',
          include: withEmulators.map((folder) => `${folder}/${allTests}`),
          fileParallelism: false,
        },
      },
    ],
  },
})
