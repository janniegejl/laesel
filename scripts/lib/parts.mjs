// The jobs in .github/workflows/checks.yml that run the steps of the check program. Every step of steps.mjs
// stands in exactly one of them, and a test holds it.
// packages: runs before anything is installed.
// rules: no code from the app, its tests or its build, so nothing in a change can answer for these.
export const PARTS = {
  packages: ['packages'],
  rules: [
    ...['types', 'ignored-files', 'sketches', 'eslint', 'format', 'harness', 'colors', 'suppressions', 'tests-policy'],
    ...['public-content', 'licenses', 'no-ai', 'gitleaks-files', 'gitleaks-history', 'osv-scanner', 'actionlint'],
    ...['zizmor', 'workflow-locks', 'settings-files', 'npm-ci'],
  ],
  app: ['tests', 'build', 'build-output', 'browser'],
  'check-program': ['scripts'],
}
