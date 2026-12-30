// Looks at the app on its real address: is it the version we just published, with the right headers?
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { isDeepStrictEqual } from 'node:util'
import { Stop, readSettings, runProgram, writeSummary } from '../lib/github.mjs'
import { projectRoot } from '../lib/tools.mjs'

const PAGES = ['/', '/sign-in', '/index.html', '/version.json']
const HIDDEN_FROM_SEARCH = 'X-Robots-Tag'

/** The headers of a rule in firebase.json, by name. */
function headersOf({ headers }, source) {
  const rule = headers.find((found) => found.source === source)
  if (!rule) throw new Stop(`firebase.json har ingen regel for ${source}.`)
  return Object.fromEntries(rule.headers.map(({ key, value }) => [key, value]))
}

function compareHeaders(path, response, expected) {
  return Object.entries(expected)
    .filter(([name, value]) => response.headers.get(name) !== value)
    .map(([name]) => `${path} har ikke den rigtige header ${name}.`)
}

async function look({ address, expected, hosting }) {
  const get = async (path) => {
    // The version must come from the server and not from something on the way.
    const response = await fetch(`${address}${path}`, { cache: 'no-store', signal: AbortSignal.timeout(15_000) })
    if (!response.ok) throw new Error(`${path} svarede ${response.status}.`)
    return { path, response, text: await response.text() }
  }
  const pages = await Promise.all(PAGES.map(get))
  const everywhere = headersOf(hosting, '**')
  const problems = pages.flatMap(({ path, response }) => compareHeaders(path, response, everywhere))

  const live = JSON.parse(pages.find(({ path }) => path === '/version.json').text)
  if (!isDeepStrictEqual(live, expected)) {
    problems.push(`Adressen viser ${JSON.stringify(live)} og ikke ${JSON.stringify(expected)}.`)
  }
  if (!(HIDDEN_FROM_SEARCH in everywhere) && pages[0].response.headers.has(HIDDEN_FROM_SEARCH)) {
    problems.push('Siden beder søgemaskiner om at holde sig væk. Det må kun QA.')
  }
  const asset = /\/assets\/[\w.-]+/.exec(pages[0].text)?.[0]
  if (!asset) return [...problems, 'Forsiden henter ingen filer fra /assets/.']
  const { response } = await get(asset)
  return [...problems, ...compareHeaders(asset, response, { ...everywhere, ...headersOf(hosting, '/assets/**') })]
}

async function lookOnce(what) {
  try {
    return await look(what)
  } catch (error) {
    if (error instanceof Stop) throw error
    return [`Adressen svarede ikke rigtigt: ${error.message}`]
  }
}

/** Looks until everything is right. New files can take a little while to reach all of Firebase's servers. */
export async function verifyLive({ address, expected, hosting, patience = 180_000, interval = 5000 }) {
  const deadline = Date.now() + patience
  for (;;) {
    const problems = await lookOnce({ address, expected, hosting })
    if (problems.length === 0) return
    if (Date.now() + interval > deadline) {
      throw new Stop([`${address} er ikke, som den skal være:`, ...problems].join('\n- '))
    }
    await sleep(interval)
  }
}

if (import.meta.main) {
  await runProgram(async () => {
    const [address, version, commit, environment] = readSettings('ADDRESS', 'VERSION', 'COMMIT', 'ENVIRONMENT')
    const { hosting: sites } = JSON.parse(readFileSync(join(projectRoot, 'firebase.json'), 'utf8'))
    const hosting = sites.find(({ target }) => target === environment)
    await verifyLive({ address, expected: { version, commit, environment }, hosting })
    writeSummary(`✅ ${version} (${commit.slice(0, 7)}) ligger nu i ${environment}: ${address}`)
  })
}
