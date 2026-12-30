// The guard in tests/browser/fixtures.ts, tried on small pages in a real browser. When it goes blind, every
// browser test stays green, so nothing else would show it.
import { cpSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { stripVTControlCharacters } from 'node:util'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { createProject, link, removeProjects, repo, run } from './project'

const script = (code: string) => `<script src="/${encodeURIComponent(code)}.js"></script>`
const HIDDEN_REFUSAL = "try { new Function('') } catch {}"

const PAGES: Record<string, string> = {
  '/calm': '',
  '/inline': '<script>window.x = 1</script>',
  '/hidden': script(HIDDEN_REFUSAL),
  '/console': script("console.error('said aloud')"),
  '/rejection': script("Promise.reject(new Error('nobody caught it'))"),
}

const open = (page: string) => `await page.goto('${page}')`
const openPopup = (page: string) =>
  `const [popup] = await Promise.all([page.waitForEvent('popup'), page.evaluate(() => { window.open('${page}') })])
   await popup.waitForLoadState()`

/** What each small test does. All of them must fail, apart from those that are `calm`. */
const TRIALS = {
  inline: open('/inline'),
  hidden: open('/hidden'),
  console: open('/console'),
  rejection: open('/rejection'),
  popup: `${open('/calm')}\n${openPopup('/hidden')}`,
  excused: `expectConsoleError('Content Security Policy')\n${open('/inline')}`,
  missing: `expectConsoleError('it never comes')\n${open('/calm')}`,
  empty: `expectConsoleError('')\n${open('/console')}`,
  short: `expectConsoleError(' aloud  ')\n${open('/console')}`,
  'calm page': open('/calm'),
  'calm expected': `expectConsoleError('said aloud')\n${open('/console')}`,
  'calm leaving': `${open('/calm')}\nawait page.evaluate(() => { setTimeout(() => { location.href = '/calm?2' }) })`,
  'calm closing': `${open('/calm')}\n${openPopup('/calm')}\nawait popup.evaluate(() => { setTimeout(() => window.close()) })`,
}
type Trial = keyof typeof TRIALS

// Only a test that needs expectConsoleError asks for it. The guard has to watch the others as well.
const asTest = ([name, body]: [string, string]) => `
test('${name}', async ({ page${body.includes('expectConsoleError') ? ', expectConsoleError' : ''} }) => {
  // An expected failure lets the next test use the same browser.
  test.fail(${!name.startsWith('calm')})
  ${body}
})`

interface Report {
  suites: { specs: { title: string; tests: { results: { errors: { message: string }[] }[] }[] }[] }[]
}

const server = createServer(({ url = '' }, answer) => {
  const path = new URL(url, 'http://localhost').pathname
  const isScript = path.endsWith('.js')
  answer.writeHead(200, {
    'Content-Type': isScript ? 'text/javascript' : 'text/html',
    'Content-Security-Policy': "default-src 'none'; script-src 'self'; img-src data:",
  })
  // The icon stops the browser from asking for one, which would be refused.
  const page = `<!doctype html><link rel="icon" href="data:," />${PAGES[path] ?? ''}`
  answer.end(isScript ? decodeURIComponent(path.slice(1, -3)) : page)
})

const reasons = new Map<string, string>()

beforeAll(async () => {
  await new Promise<void>((done) => {
    server.listen(0, '127.0.0.1', done)
  })
  const { port } = server.address() as AddressInfo
  const root = createProject({
    'package.json': '{ "type": "module" }',
    'playwright.config.ts': `export default { workers: 1, use: { baseURL: 'http://127.0.0.1:${port}' } }`,
    'guard.spec.ts': `import { test } from './fixtures'\n${Object.entries(TRIALS).map(asTest).join('\n')}`,
  })
  cpSync(join(repo, 'tests/browser/fixtures.ts'), join(root, 'fixtures.ts'))
  link(root, 'node_modules')
  const program = join('node_modules', '@playwright', 'test', 'cli.js')
  const { stdout, stderr } = await run(root, [program, 'test', '--reporter=json'])
  if (!stdout.startsWith('{')) throw new Error(stderr)
  const { suites } = JSON.parse(stdout) as Report
  for (const { title, tests } of suites.flatMap(({ specs }) => specs)) {
    const errors = tests.flatMap(({ results }) => results.flatMap((found) => found.errors))
    reasons.set(title, stripVTControlCharacters(errors.map(({ message }) => message).join('\n')))
  }
  expect([...reasons.keys()]).toEqual(Object.keys(TRIALS))
}, 60_000)

afterAll(() => {
  server.close()
  removeProjects()
})

const because = (trial: Trial) => reasons.get(trial)

it('fails when the headers refuse something, also when the code hides it or it is in a popup', () => {
  expect(because('inline')).toContain('script-src-elem refused inline')
  expect(because('hidden')).toContain('script-src refused eval')
  expect(because('popup')).toContain('script-src refused eval')
})

it('fails on an error in the console, and on one that nobody caught', () => {
  expect(because('console')).toContain('said aloud')
  expect(because('rejection')).toContain('nobody caught it')
})

it('only excuses an error that is named, and never a refusal', () => {
  expect(because('excused')).toContain('script-src-elem refused inline')
  expect(because('missing')).toContain('expected errors that never came')
  expect(because('empty')).toContain('expectConsoleError needs')
  expect(because('short')).toContain('expectConsoleError needs')
})

it('is calm about a page without errors, one that is left and one that closes', () => {
  const calm = Object.keys(TRIALS).filter((name) => name.startsWith('calm'))
  expect(calm.map((name) => [name, reasons.get(name)])).toEqual(calm.map((name) => [name, '']))
})
