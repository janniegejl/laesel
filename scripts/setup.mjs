// Gets everything a fresh checkout needs. Safe to run again. Messages are in Danish.
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { firebaseCommand, isEmulatorInstalled } from './lib/emulators.mjs'
import { installTool, isInstalled, projectRoot, toolInfo, toolNames } from './lib/tools.mjs'

const playwright = join(projectRoot, 'node_modules', '@playwright', 'test', 'cli.js')
const chromiumSize = 'ca. 315 MB'
const emulatorSize = 'ca. 133 MB'
// Not in tools.json: Playwright and Firebase get these themselves.
const CHROMIUM = 'chromium'
const EMULATOR = 'emulator'
const choices = [...toolNames, CHROMIUM, EMULATOR]

const failures = {
  checksum: 'Filen er ikke den forventede (forkert kontrolsum), så den er slettet. Kør npm run setup igen.',
  download: 'Kunne ikke hente filen. Tjek internetforbindelsen, og kør npm run setup igen.',
  unpack: 'Kunne ikke pakke filen ud. Kør npm run setup igen.',
}

class Stop extends Error {}

// GitHub asks with the newest checks.yml, which may name a tool that came after this version.
const isRollback = process.env.ROLLBACK === 'true'

function readArguments(args) {
  let yes = false
  let only
  for (const arg of args) {
    if (arg === '--yes') yes = true
    else if (arg.startsWith('--only=')) only = arg.slice('--only='.length).split(',')
    else throw new Stop(`Ukendt valg: ${arg}. Brug --yes eller --only=navn,navn.`)
  }
  const unknown = only?.find((name) => !choices.includes(name))
  if (unknown !== undefined && isRollback) {
    console.log(`Springes over i en tilbagerulning, for denne version kender det ikke: ${unknown}`)
    return { yes, only: only.filter((name) => choices.includes(name)) }
  }
  if (unknown !== undefined) throw new Stop(`Ukendt værktøj: ${unknown}. Vælg mellem ${choices.join(', ')}.`)
  return { yes, only }
}

function checkNode() {
  const [major, minor] = process.versions.node.split('.').map(Number)
  if (major < 24 || (major === 24 && minor < 18)) {
    throw new Stop(`Node ${process.versions.node} er for gammel. Installér Node 24 og prøv igen.`)
  }
  if (major > 24) console.log(`Bemærk: Du har Node ${process.versions.node}. Projektet bruger Node 24.`)
}

function isChromiumInstalled() {
  if (!existsSync(playwright)) throw new Stop('Pakkerne mangler. Kør først: npm ci')
  const plan = execFileSync(process.execPath, [playwright, 'install', 'chromium', '--dry-run'], { encoding: 'utf8' })
  const folders = [...plan.matchAll(/Install location:\s*(.+)/g)].map((match) => match[1].trim())
  return folders.length > 0 && folders.every((folder) => existsSync(join(folder, 'INSTALLATION_COMPLETE')))
}

const megabytes = (bytes) => `${(bytes / 1_000_000).toLocaleString('da-DK', { maximumFractionDigits: 1 })} MB`

function showDownloads({ tools, chromium, emulator }) {
  console.log('Følgende skal hentes:\n')
  for (const name of tools) {
    const { version, size, source, url } = toolInfo(name)
    console.log(`- ${name} ${version}, ${megabytes(size)}, fra ${source}\n  ${url}`)
  }
  if (chromium) console.log(`- Chromium til browsertests, ${chromiumSize}, fra Playwright (cdn.playwright.dev)`)
  if (emulator) {
    console.log(`- Firestore-emulator til øvedatabasen, ${emulatorSize}, fra Google (storage.googleapis.com)`)
  }
  console.log('')
}

async function confirm() {
  if (!process.stdin.isTTY) {
    throw new Stop('Der er ingen terminal at spørge i. Kør: npm run setup -- --yes')
  }
  const prompt = createInterface({ input: process.stdin, output: process.stdout })
  // Ctrl+C and Ctrl+D abort the question, which counts as no.
  const answer = await prompt.question('Vil du hente det nu? (ja/nej) ').catch(() => '')
  prompt.close()
  if (!['j', 'ja'].includes(answer.trim().toLowerCase())) throw new Stop('Intet er hentet.')
}

async function install(name) {
  console.log(`Henter ${name} ...`)
  try {
    await installTool(name)
  } catch (error) {
    const reason = failures[error.code] ?? 'Der opstod en uventet fejl. Kør npm run setup igen.'
    throw new Stop(`Kunne ikke installere ${name}. ${reason}\nTeknisk detalje: ${error.message}`)
  }
}

function installChromium() {
  console.log('Henter Chromium ...')
  const run = spawnSync(process.execPath, [playwright, 'install', 'chromium'], {
    stdio: 'inherit',
    // Without this Playwright also deletes browsers that other projects on the machine left behind.
    env: { ...process.env, PLAYWRIGHT_SKIP_BROWSER_GC: '1' },
  })
  if (run.status !== 0) throw new Stop('Kunne ikke hente Chromium. Kør npm run setup igen.')
}

// firebase-tools downloads the version it needs itself and checks that the file is the right one.
function installEmulator() {
  console.log('Henter Firestore-emulatoren ...')
  const folder = join(projectRoot, '.cache', 'emulators', 'setup')
  mkdirSync(join(folder, 'tmp'), { recursive: true })
  const { args, env } = firebaseCommand(['setup:emulators:firestore'], folder)
  spawnSync(process.execPath, args, { cwd: folder, env, stdio: 'inherit' })
  rmSync(folder, { recursive: true, force: true })
  if (!isEmulatorInstalled()) {
    throw new Stop('Kunne ikke hente Firestore-emulatoren. Tjek internetforbindelsen, og kør npm run setup igen.')
  }
}

function git(...args) {
  return execFileSync('git', args, { cwd: projectRoot, encoding: 'utf8' }).trim()
}

// The two functions below return false when something is left for the user to look at.
function setHooks() {
  if (!existsSync(join(projectRoot, '.git'))) {
    console.log('Bemærk: Mappen er ikke et Git-projekt, så Git-kontrollerne er ikke slået til.')
    return false
  }
  git('config', '--local', 'core.hooksPath', '.githooks')
  return true
}

/** "owner/name" of the repository that origin points to, or undefined when it is not on GitHub. */
function repositoryOnGitHub() {
  if (!existsSync(join(projectRoot, '.git')) || !git('remote').split('\n').includes('origin')) return undefined
  const address = git('remote', 'get-url', 'origin')
  return /^(?:https:\/\/|ssh:\/\/)?(?:[^/@]+@)?github\.com[/:]([^/]+\/[^/]+?)(?:\.git)?\/?$/i.exec(address)?.[1]
}

// GH_REPO would point gh at another repository.
const { GH_REPO: _, ...environment } = process.env

function gh(args, timeout) {
  return spawnSync('gh', args, { encoding: 'utf8', env: { ...environment, GH_PROMPT_DISABLED: '1' }, timeout })
}

const ask = (path) => gh(['api', '--hostname', 'github.com', path, '--silent'], 10_000)

// Listing deploy keys needs administrator rights. Only answers that prove the login
// lacks them count as "no"; being offline or logged out proves nothing.
function administratorRights(repository) {
  const keys = ask(`repos/${repository}/keys`)
  if (keys.status === 0) return 'yes'
  const answer = keys.stderr ?? ''
  if (/(Resource not accessible by|Must have admin rights).*\(HTTP 403\)/.test(answer)) return 'no'
  // GitHub also says 404 about a repository the login cannot see at all.
  if (answer.includes('(HTTP 404)') && ask(`repos/${repository}`).status === 0) return 'no'
  return 'unknown'
}

// Only reads. Claude must not have administrator rights.
function checkGitHub() {
  const { error } = gh(['--version'], 5000)
  if (error?.code === 'ENOENT') {
    console.log('Bemærk: GitHubs værktøj "gh" mangler. Uden det kan Claude ikke oprette pull requests.')
    return false
  }
  const repository = repositoryOnGitHub()
  if (!repository) {
    console.log('Bemærk: Rettighederne i "gh" kontrolleres, når projektet ligger på GitHub.')
    return false
  }
  // Any other error is that it did not answer in time.
  const rights = error ? 'unknown' : administratorRights(repository)
  if (rights === 'yes') {
    console.log(
      'ADVARSEL: "gh" er logget ind med administratorrettigheder til projektet.\n' +
        'Claude bør kun have en begrænset nøgle. Se guiden om GitHub-adgang, før Claude arbejder videre.',
    )
  }
  if (rights === 'unknown') {
    console.log(
      'Bemærk: Rettighederne i "gh" kunne ikke kontrolleres. Tjek internetforbindelsen og login til GitHub,\n' +
        'og kør npm run setup igen.',
    )
  }
  return rights === 'no'
}

async function main() {
  const { yes, only } = readArguments(process.argv.slice(2))
  checkNode()

  // --only is for getting single things, for example on GitHub, so the rest is skipped.
  const wanted = only ?? choices
  const tools = toolNames.filter((name) => wanted.includes(name) && !isInstalled(name))
  const chromium = wanted.includes(CHROMIUM) && !isChromiumInstalled()
  const emulator = wanted.includes(EMULATOR) && !isEmulatorInstalled()

  if (tools.length > 0 || chromium || emulator) {
    showDownloads({ tools, chromium, emulator })
    if (!yes) await confirm()
    for (const name of tools) await install(name)
    if (chromium) installChromium()
    if (emulator) installEmulator()
  }

  if (only) {
    console.log('De valgte værktøjer er på plads.')
    return
  }
  const hooks = setHooks()
  const allInPlace = checkGitHub() && hooks
  console.log(allInPlace ? 'Alt er på plads.' : 'Opsætningen er færdig. Læs bemærkningen ovenfor.')
}

function explanation(error) {
  if (error instanceof Stop) return error.message
  if (error.code === 'platform') {
    return `Denne computer (${process.platform}-${process.arch}) understøttes ikke. Projektet virker på Mac og på Linux (x64).`
  }
  return `Opsætningen stoppede med en teknisk fejl. Kør npm run setup igen.\nTeknisk detalje: ${error.stack}`
}

try {
  await main()
} catch (error) {
  console.error(explanation(error))
  process.exitCode = 1
}
