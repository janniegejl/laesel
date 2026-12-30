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

const image = (address: string) => `<img src="${address}" />`
/** What Firebase asks for when it has lost its connection, with a new number each time. */
const LOST_CONNECTION = 'https://www.google.com/images/cleardot.gif'

const load = (address: string) => `<script src="${address}"></script>`
const CHANNEL = '/google.firestore.v1.Firestore/Listen/channel'

const PAGES: Record<string, string> = {
  '/calm': '',
  '/inline': '<script>window.x = 1</script>',
  '/hidden': script(HIDDEN_REFUSAL),
  '/lost': image(`${LOST_CONNECTION}?zx=1a2b3c`) + image(LOST_CONNECTION),
  '/other-image': image('https://www.google.com/images/other.gif'),
  '/other-place': image('https://example.com/images/cleardot.gif'),
  '/more-said': image(`${LOST_CONNECTION}?title=secret`),
  '/not-image': `<script src="${LOST_CONNECTION}"></script>`,
  // The server below answers with the status that the address asks for.
  '/forgotten': load(`${CHANNEL}?VER=8&database=x&RID=rpc&SID=abc&status=400`),
  '/never-opened': load(`${CHANNEL}?VER=8&database=x&RID=1&status=400`),
  '/broken-channel': load(`${CHANNEL}?VER=8&SID=abc&status=500`),
  '/other-answer': load('/other/channel?SID=abc&status=400'),
  '/console': script("console.error('said aloud')"),
  '/rejection': script("Promise.reject(new Error('nobody caught it'))"),
}

const open = (page: string) => `await page.goto('${page}')`
const openPopup = (page: string) =>
  `const [popup] = await Promise.all([page.waitForEvent('popup'), page.evaluate(() => { window.open('${page}') })])
   await popup.waitForLoadState()`

/** The page itself, but with other headers than the server's. */
const answerWith = (headers: string) =>
  `await page.route('**/inline', (route) => route.fulfill({ contentType: 'text/html', body: '<p>', ${headers} }))
   await page.goto('/inline')`

/** What each small test does. All of them must fail, apart from those that are `calm`. */
const TRIALS = {
  inline: open('/inline'),
  hidden: open('/hidden'),
  console: open('/console'),
  rejection: open('/rejection'),
  'other image': open('/other-image'),
  'other place': open('/other-place'),
  'more said': open('/more-said'),
  'not an image': open('/not-image'),
  'never opened': open('/never-opened'),
  'broken channel': open('/broken-channel'),
  'other answer': open('/other-answer'),
  popup: `${open('/calm')}\n${openPopup('/hidden')}`,
  // The tab is busy for a moment, so its error only counts when that very tab is waited for.
  'second tab': `${open('/calm')}
    const other = await page.context().newPage()
    await other.goto('/calm')
    await other.evaluate((busyUntil) => {
      setTimeout(() => {
        while (Date.now() < busyUntil);
        console.error('on the last line')
      })
    }, Date.now() + 300)`,
  'no policy': answerWith('headers: {}'),
  'open policy': answerWith(`headers: { 'Content-Security-Policy': "default-src * 'unsafe-inline'" }`),
  excused: `expectConsoleError('Content Security Policy')\n${open('/inline')}`,
  missing: `expectConsoleError('it never comes')\n${open('/calm')}`,
  empty: `expectConsoleError('')\n${open('/console')}`,
  short: `expectConsoleError(' aloud  ')\n${open('/console')}`,
  'calm page': open('/calm'),
  'calm lost connection': open('/lost'),
  'calm forgotten connection': open('/forgotten'),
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
  /** What stopped the file itself from being read. */
  errors: { message: string }[]
  suites: { specs: { title: string; tests: { results: { errors: { message: string }[] }[] }[] }[] }[]
}

const POLICY = "default-src 'none'; script-src 'self'; img-src data:"

const server = createServer(({ url = '' }, answer) => {
  const { pathname: path, searchParams } = new URL(url, 'http://localhost')
  const isScript = path.endsWith('.js')
  answer.writeHead(Number(searchParams.get('status') ?? 200), {
    'Content-Type': isScript ? 'text/javascript' : 'text/html',
    'Content-Security-Policy': POLICY,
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
    'firebase.test.json': JSON.stringify({
      hosting: { headers: [{ source: '**', headers: [{ key: 'Content-Security-Policy', value: POLICY }] }] },
    }),
    'playwright.config.ts': `export default { workers: 1, use: { baseURL: 'http://127.0.0.1:${port}' } }`,
    'guard.spec.ts': `import { test } from './fixtures'\n${Object.entries(TRIALS).map(asTest).join('\n')}`,
  })
  cpSync(join(repo, 'tests/browser/fixtures.ts'), join(root, 'fixtures.ts'))
  link(root, 'node_modules')
  const program = join('node_modules', '@playwright', 'test', 'cli.js')
  const { stdout, stderr } = await run(root, [program, 'test', '--reporter=json'])
  if (!stdout.startsWith('{')) throw new Error(stderr)
  const { suites, errors: problems } = JSON.parse(stdout) as Report
  expect(problems).toEqual([])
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

it('is only calm about the one image that Firebase asks for', () => {
  expect(because('other image')).toContain('img-src refused https://www.google.com/images/other.gif')
  expect(because('other place')).toContain('img-src refused https://example.com/images/cleardot.gif')
  expect(because('more said')).toContain('cleardot.gif?title=secret')
  expect(because('not an image')).toContain('script-src-elem refused https://www.google.com/images/cleardot.gif')
})

it('is only calm about a connection that the database had numbered and forgot', () => {
  expect(because('never opened')).toContain('status of 400')
  expect(because('broken channel')).toContain('status of 500')
  expect(because('other answer')).toContain('/other/channel')
})

it('fails on an error in the console, and on one that nobody caught', () => {
  expect(because('console')).toContain('said aloud')
  expect(because('rejection')).toContain('nobody caught it')
  expect(because('second tab')).toContain('on the last line')
})

it('fails when a page comes without the policy of the project', () => {
  expect(because('no policy')).toContain('without the policy in firebase.test.json')
  expect(because('open policy')).toContain('without the policy in firebase.test.json')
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
