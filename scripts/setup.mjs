// Gets everything a fresh checkout needs. Safe to run again. Messages are in Danish.
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { installTool, isInstalled, projectRoot, toolInfo, toolNames } from './lib/tools.mjs'

const playwright = join(projectRoot, 'node_modules', '@playwright', 'test', 'cli.js')
const chromiumSize = 'ca. 315 MB'

class Stop extends Error {}

function readArguments(args) {
  let yes = false
  let only
  for (const arg of args) {
    if (arg === '--yes') yes = true
    else if (arg.startsWith('--only=')) only = arg.slice('--only='.length).split(',')
    else throw new Stop(`Ukendt valg: ${arg}. Brug --yes eller --only=navn,navn.`)
  }
  const unknown = only?.find((name) => !toolNames.includes(name))
  if (unknown !== undefined) throw new Stop(`Ukendt værktøj: ${unknown}. Vælg mellem ${toolNames.join(', ')}.`)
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

function showDownloads(tools, chromium) {
  console.log('Følgende skal hentes:\n')
  for (const name of tools) {
    const { version, size, source, url } = toolInfo(name)
    console.log(`- ${name} ${version}, ${megabytes(size)}, fra ${source}\n  ${url}`)
  }
  if (chromium) console.log(`- Chromium til browsertests, ${chromiumSize}, fra Playwright (cdn.playwright.dev)`)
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
    const reason = error.message.includes('checksum')
      ? 'Filen er ikke den forventede (forkert kontrolsum), så den er slettet.'
      : `Teknisk fejl: ${error.message}`
    throw new Stop(`Kunne ikke installere ${name}. ${reason}\nKør npm run setup igen.`)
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

function git(...args) {
  return execFileSync('git', args, { cwd: projectRoot, encoding: 'utf8' }).trim()
}

function setHooks() {
  if (!existsSync(join(projectRoot, '.git'))) {
    console.log('Bemærk: Mappen er ikke et Git-projekt, så Git-kontrollerne er ikke slået til.')
    return
  }
  git('config', '--local', 'core.hooksPath', '.githooks')
}

// Only reads. Listing deploy keys needs administrator rights, which Claude must not have.
function checkGitHub() {
  if (spawnSync('gh', ['--version']).error) {
    console.log('Bemærk: GitHubs værktøj "gh" mangler. Uden det kan Claude ikke oprette pull requests.')
    return
  }
  if (!existsSync(join(projectRoot, '.git')) || git('remote') === '') {
    console.log('Bemærk: Projektet er ikke koblet til GitHub endnu, så rettighederne i "gh" er ikke kontrolleret.')
    return
  }
  const keys = spawnSync('gh', ['api', 'repos/{owner}/{repo}/keys', '--silent'], {
    cwd: projectRoot,
    env: { ...process.env, GH_PROMPT_DISABLED: '1' },
    timeout: 10_000,
  })
  if (keys.status === 0) {
    console.log(
      'ADVARSEL: "gh" er logget ind med administratorrettigheder til projektet.\n' +
        'Claude bør kun have en begrænset nøgle. Se guiden om GitHub-adgang, før Claude arbejder videre.',
    )
  }
}

async function main() {
  const { yes, only } = readArguments(process.argv.slice(2))
  checkNode()

  const tools = (only ?? toolNames).filter((name) => !isInstalled(name))
  // --only is for getting single tools, for example on GitHub, so the rest is skipped.
  const chromium = !only && !isChromiumInstalled()

  if (tools.length > 0 || chromium) {
    showDownloads(tools, chromium)
    if (!yes) await confirm()
    for (const name of tools) await install(name)
    if (chromium) installChromium()
  }

  if (!only) {
    setHooks()
    checkGitHub()
  }
  console.log('Alt er på plads.')
}

try {
  await main()
} catch (error) {
  console.error(error instanceof Stop ? error.message : `Opsætningen stoppede med en teknisk fejl: ${error.stack}`)
  process.exitCode = 1
}
