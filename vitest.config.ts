import vue from '@vitejs/plugin-vue'
import { configDefaults, defineConfig } from 'vitest/config'

// These need the emulators, so they only run through scripts/with-emulators.mjs.
const withEmulators = ['tests/rules/**', 'tests/security/**', 'tests/emulator/**']
// These try the check program itself, so only the full check runs them, and only when it has changed.
const checkProgram = 'tests/scripts/**'
// These show components, which needs an imitation of a browser.
const components = 'tests/components/**'
// Refuses a connection to the emulators, for the tests that must do without them.
const withoutEmulators = 'tests/no-emulators.ts'
const allTests = '**/*.{test,spec}.?(c|m)[jt]s?(x)'

/** Two files with emulator tests at a time instead of one. The other way is slower and proven. */
const EMULATOR_FILES_TOGETHER = false
// These change the access rules for everybody meanwhile, so they never run beside the others.
const alone = ['tests/emulator/library-listeners.test.ts', 'tests/emulator/next-version.test.ts']
const emulatorTests = withEmulators.map((folder) => `${folder}/${allTests}`)
// The slowest take 5 s on a quiet machine. A test that is given up goes on and disturbs the next.
const emulatorLimits = { testTimeout: 120_000, hookTimeout: 120_000 }

export default defineConfig({
  plugins: [vue()],
  test: {
    allowOnly: false,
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
      // lcov is for SonarQube on GitHub.
      reporter: ['text-summary', 'lcovonly'],
      thresholds: { statements: 80, branches: 80, functions: 80, lines: 80 },
    },
    // The mode must stand on each project: Vitest does not pass it on, and its own, "test", is unknown to
    // src/data/environment.ts. It is e2e for all of them, never development: the app would connect to the
    // practice database that may be open on this machine, and a test could overwrite it.
    projects: [
      {
        extends: true,
        mode: 'e2e',
        test: {
          name: 'unit',
          setupFiles: withoutEmulators,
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
        mode: 'e2e',
        test: {
          name: 'components',
          environment: 'happy-dom',
          setupFiles: withoutEmulators,
          include: [`${components}/${allTests}`],
        },
      },
      {
        extends: true,
        mode: 'e2e',
        test: {
          name: 'scripts',
          include: [`${checkProgram}/${allTests}`],
          // They start other programs. The slowest take 20 s on a quiet machine, and GitHub's are much smaller.
          testTimeout: 180_000,
          hookTimeout: 180_000,
        },
      },
      {
        extends: true,
        mode: 'e2e',
        // The tests share one database. Each has its own user in it, and those in tests/rules/ a project of their own.
        test: {
          name: 'emulator',
          include: emulatorTests,
          exclude: [...configDefaults.exclude, ...alone],
          fileParallelism: EMULATOR_FILES_TOGETHER,
          ...emulatorLimits,
        },
      },
      {
        extends: true,
        mode: 'e2e',
        test: {
          name: 'emulator-alone',
          include: alone,
          fileParallelism: false,
          // After all the others.
          sequence: { groupOrder: 1 },
          ...emulatorLimits,
        },
      },
    ],
  },
})
