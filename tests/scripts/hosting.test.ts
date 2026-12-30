import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { makeTestHosting } from '../../scripts/make-test-hosting.mjs'
import { repo } from './project'

interface Hosting {
  target?: string
  headers: { source: string; headers: { key: string; value: string }[] }[]
}

const read = (file: string): unknown => JSON.parse(readFileSync(join(repo, file), 'utf8'))
const real = read('firebase.json') as { hosting: Hosting[] }
const siteFor = (target: string) => real.hosting.find((site) => site.target === target)

it('gives QA the same as real users, except that search engines are asked to stay away', () => {
  const text = JSON.stringify(siteFor('qa'))
  const noindex = '{"key":"X-Robots-Tag","value":"noindex"},'
  expect(text).toContain(noindex)
  expect(text.replace(noindex, '').replace('"target":"qa"', '"target":"production"')).toBe(
    JSON.stringify(siteFor('production')),
  )
})

it('tests with the headers for real users, and only lets the app talk to the emulators as well', () => {
  const made = makeTestHosting(real, read('firebase.test.json')) as Hosting
  const policy = made.headers[0]?.headers[0]?.value
  expect(policy).toContain('securetoken.googleapis.com http://127.0.0.1:9210 http://127.0.0.1:8210; ')
  expect(policy).toContain('frame-src https://*.firebaseapp.com http://127.0.0.1:9210; ')
  const text = JSON.stringify({ target: 'production', ...made })
  expect(text.replace(/ http:\/\/127\.0\.0\.1:\d+/g, '').replace('"dist-e2e"', '"dist"')).toBe(
    JSON.stringify(siteFor('production')),
  )
})
