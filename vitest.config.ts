import vue from '@vitejs/plugin-vue'
import { configDefaults, defineConfig } from 'vitest/config'

// These need the emulators, so they only run through scripts/with-emulators.mjs.
const withEmulators = ['tests/rules/**', 'tests/security/**', 'tests/emulator/**']
// These try the check program itself, so only the full check runs them.
const checkProgram = 'tests/scripts/**'
// These show components, which needs an imitation of a browser.
const components = 'tests/components/**'
const allTests = '**/*.{test,spec}.?(c|m)[jt]s?(x)'

export default defineConfig({
  plugins: [vue()],
  // src/data/environment.ts refuses to start with Vitest's own mode, "test".
  mode: 'development',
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
    projects: [
      {
        extends: true,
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
        test: { name: 'components', environment: 'happy-dom', include: [`${components}/${allTests}`] },
      },
      {
        extends: true,
        test: { name: 'scripts', include: [`${checkProgram}/${allTests}`] },
      },
      {
        extends: true,
        // The tests share one database, so they take turns.
        test: {
          name: 'rules',
          include: withEmulators.map((folder) => `${folder}/${allTests}`),
          fileParallelism: false,
        },
      },
    ],
  },
})
