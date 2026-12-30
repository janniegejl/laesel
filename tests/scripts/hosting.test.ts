import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { makeTestHosting } from '../../scripts/make-test-hosting.mjs'
import { repo } from './project'

const TWO_PLACES = `The hosting in firebase.json is not what tests/scripts/hosting.test.ts says.
It protects the users, so it has to be changed in both places, on purpose.
Making the policy more open needs a yes from the owner of the project first.`

const POLICY =
  "default-src 'self'; script-src 'self' https://apis.google.com; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self' https://firestore.googleapis.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com; frame-src https://*.firebaseapp.com; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"

const TEST_POLICY =
  "default-src 'self'; script-src 'self' https://apis.google.com; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self' https://firestore.googleapis.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com http://127.0.0.1:9210 http://127.0.0.1:8210; frame-src https://*.firebaseapp.com http://127.0.0.1:9210; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"

const NO_SEARCH_ENGINES = { key: 'X-Robots-Tag', value: 'noindex' }

/** Everything apart from the name and the folder. */
const rulesWith = (policy: string, ...more: object[]) => ({
  rewrites: [{ source: '!/assets/**', destination: '/index.html' }],
  headers: [
    {
      source: '**',
      headers: [
        { key: 'Content-Security-Policy', value: policy },
        { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ...more,
        { key: 'Cache-Control', value: 'no-store' },
      ],
    },
    { source: '/assets/**', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
    // The page for a file that is missing. Otherwise the rule above would have it kept for a year.
    { source: '404.html', headers: [{ key: 'Cache-Control', value: 'no-store' }] },
  ],
})

interface Settings {
  hosting: { target: string }[]
}
const read = (file: string) => JSON.parse(readFileSync(join(repo, file), 'utf8')) as Settings

it('sends exactly these headers to QA and to real users', () => {
  expect(read('firebase.json').hosting, TWO_PLACES).toEqual([
    { target: 'qa', public: 'dist', ...rulesWith(POLICY, NO_SEARCH_ENGINES) },
    { target: 'production', public: 'dist', ...rulesWith(POLICY) },
  ])
})

it('tests with the headers for real users, and only lets the app talk to the emulators as well', () => {
  const made = makeTestHosting(read('firebase.json'), read('firebase.test.json'))
  expect(made, TWO_PLACES).toEqual({ public: 'dist-e2e', predeploy: 'exit 1', ...rulesWith(TEST_POLICY) })
})

it('says what is wrong when the hosting for real users is not there', () => {
  const renamed = { hosting: [{ target: 'live' }] }
  expect(() => {
    makeTestHosting(renamed, read('firebase.test.json'))
  }).toThrow('"production" mangler i firebase.json')
})
