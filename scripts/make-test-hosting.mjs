// Makes the hosting in firebase.test.json, which the browser tests use, from the one for real users in
// firebase.json. Only the folder is another, and the app may also talk to the emulators.
// node scripts/make-test-hosting.mjs, after a change in firebase.json. The step "browser" is red until then.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { projectRoot } from './lib/tools.mjs'

const CSP = 'Content-Security-Policy'

const read = (root, file) => JSON.parse(readFileSync(join(root, file), 'utf8'))

/** The whole policy as it is, with these addresses added to the end of one of its rules. */
function allow(policy, name, addresses) {
  const rules = policy.split('; ')
  const index = rules.findIndex((rule) => rule.startsWith(`${name} `))
  if (index < 0) throw new Error(`${name} mangler i ${CSP} i firebase.json.`)
  return rules.with(index, [rules[index], ...addresses].join(' ')).join('; ')
}

/** `real` and `test` are the contents of firebase.json and firebase.test.json. */
export function makeTestHosting(real, test) {
  const found = real.hosting.find((site) => site.target === 'production')
  if (!found) throw new Error('Udgaven "production" mangler i firebase.json. Den skal hedde det under hosting.')
  const { target, ...hosting } = found
  const [auth, firestore] = ['auth', 'firestore'].map((name) => `http://127.0.0.1:${test.emulators[name].port}`)
  // Signing in with Google shows a page from the login in a frame. For real users it is on firebaseapp.com.
  const allowEmulators = (policy) => allow(allow(policy, 'connect-src', [auth, firestore]), 'frame-src', [auth])
  const change = ({ key, value }) => ({ key, value: key === CSP ? allowEmulators(value) : value })
  return {
    ...hosting,
    public: 'dist-e2e',
    // Firebase runs this before it publishes anything, so the version for the tests never can be.
    predeploy: 'exit 1',
    headers: hosting.headers.map((rule) => ({ ...rule, headers: rule.headers.map(change) })),
  }
}

/** False when firebase.json has changed since the hosting for the tests was made. */
export function isTestHostingCurrent(root = projectRoot) {
  const test = read(root, 'firebase.test.json')
  return isDeepStrictEqual(test.hosting, makeTestHosting(read(root, 'firebase.json'), test))
}

if (import.meta.main) {
  const test = read(projectRoot, 'firebase.test.json')
  const hosting = makeTestHosting(read(projectRoot, 'firebase.json'), test)
  writeFileSync(join(projectRoot, 'firebase.test.json'), `${JSON.stringify({ ...test, hosting }, null, 2)}\n`)
}
