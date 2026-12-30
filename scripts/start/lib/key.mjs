// The small key that Claude uses on Jannie's Mac. It is tried before it is saved, and it is never shown.
import { spawnSync } from 'node:child_process'
import { Stop } from '../../lib/github.mjs'

const DAYS = 90
const KEY = /^github_pat_\w{40,}$/

/** GitHub's own page with everything chosen but the repository. */
export function newKeyPage(owner) {
  const wanted = {
    name: 'Claude på Jannies Mac',
    description: 'Claude må arbejde i laesel. Den kan ikke ændre låse eller godkende.',
    target_name: owner,
    expires_in: String(DAYS),
    contents: 'write',
    pull_requests: 'write',
    issues: 'write',
    actions: 'read',
  }
  return `https://github.com/settings/personal-access-tokens/new?${new URLSearchParams(wanted)}`
}

/**
 * Everybody can read a public repository, so only writing shows what a key can do. An empty request makes nothing:
 * GitHub answers 403 without the right to it, and 400 or 422 with it.
 */
const FORBIDDEN = {
  'låsene (Administration)': ['GET', 'keys'],
  'hemmeligheder (Secrets)': ['GET', 'actions/secrets'],
  'variabler (Variables)': ['GET', 'actions/variables'],
  'udgivelser (Deployments)': ['POST', 'deployments'],
  'miljøerne (Environments)': ['GET', 'environments/production/variables'],
  // The branch to run on is missing, so nothing is started.
  'at starte kørsler (Actions: write)': ['POST', 'actions/workflows/qa.yml/dispatches'],
}
const NEEDED = {
  'filer (Contents)': ['POST', 'git/refs'],
  'pull requests': ['POST', 'pulls'],
  'opgaver (Issues)': ['POST', 'issues'],
}

/** Stops if the key can do too much or too little. Gives the date it runs out, when GitHub says it. */
export async function tryKey(key, repository, fetch = globalThis.fetch) {
  const address = `https://api.github.com/repos/${repository}`
  const ask = (method, path) =>
    fetch(path ? `${address}/${path}` : address, {
      method,
      headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${key}` },
      body: method === 'POST' ? '{}' : undefined,
      signal: AbortSignal.timeout(30_000),
    })
  const repo = await ask('GET', '')
  if (!repo.ok) throw new Stop(`GitHub kender ikke nøglen (${repo.status}). Kopiér den igen, eller lav en ny.`)
  for (const [what, request] of Object.entries(FORBIDDEN)) {
    const { status } = await ask(...request)
    if (status !== 403 && status !== 404) {
      throw new Stop(`Nøglen må ikke have adgang til ${what} (svar ${status}). Slet den på GitHub, og lav en ny.`)
    }
  }
  for (const [what, request] of Object.entries(NEEDED)) {
    const { status } = await ask(...request)
    if (status !== 400 && status !== 422) {
      throw new Stop(`Nøglen kan ikke skrive ${what} i laesel (svar ${status}). Slet den på GitHub, og lav en ny.`)
    }
  }
  return repo.headers.get('github-authentication-token-expiration')?.slice(0, 10)
}

/** `env`: the ordinary login of the Mac, the one Claude uses. */
export function saveKey(key, { env = process.env, run = spawnSync } = {}) {
  const gh = (args, input) => run('gh', args, { encoding: 'utf8', env, input })
  // A login that no longer works also makes the status an error, so the accounts are counted as well.
  const accounts = () => {
    const { status, stdout, stderr } = gh(['auth', 'status', '--hostname', 'github.com'])
    return Math.max(status === 0 ? 1 : 0, `${stdout}${stderr}`.match(/github\.com account/g)?.length ?? 0)
  }
  // A login from before may be able to do everything, so it goes first.
  if (accounts() > 0) {
    const out = gh(['auth', 'logout', '--hostname', 'github.com'])
    if (out.status !== 0) throw new Stop('Kunne ikke logge den gamle adgang ud. Kør selv: gh auth logout')
  }
  // The key goes in as text and not as an argument, which other programs on the Mac could read.
  const saved = gh(['auth', 'login', '--hostname', 'github.com', '--git-protocol', 'https', '--with-token'], key)
  if (saved.status !== 0) throw new Stop('Nøglen kunne ikke gemmes i Mac’ens nøglering. Prøv igen.')
  if (accounts() > 1) {
    throw new Stop('Der er stadig en ældre adgang på Mac’en. Fjern den med gh auth logout, og kør linjen igen.')
  }
  if (gh(['auth', 'setup-git', '--hostname', 'github.com']).status !== 0) {
    throw new Stop('Git kunne ikke sættes til at bruge nøglen. Prøv igen.')
  }
}

export async function giveClaudeKey({ github, terminal, saveKey: save = saveKey, tryKey: test = tryKey }) {
  const { say } = terminal
  terminal.open(newKeyPage(github.owner()))
  say('GitHub åbner en side, hvor det meste er valgt. Gør kun dette:')
  say('  1. Under "Repository access": vælg "Only select repositories" og derefter laesel.')
  say('  2. Se, at der står Contents, Issues og Pull requests: Read and write. Actions: Read-only.')
  say('  3. Tryk "Generate token", og kopiér nøglen. Den må aldrig sættes ind i en samtale med Claude.')
  const key = await terminal.askSecret('Sæt nøglen ind her, og tryk Enter:')
  // An empty clipboard: the key must not be pasted into something else later, also when it is refused.
  terminal.copy('')
  if (!KEY.test(key)) throw new Stop('Det ligner ikke en nøgle af den rigtige slags. Den begynder med github_pat_.')
  const expires = await test(key, github.repository)
  // GitHub gives no harmless way to try these.
  say('Låse, hemmeligheder, variabler, miljøer, udgivelser og start af kørsler er prøvet: det kan nøglen ikke.')
  say('Se selv på siden med nøglen: kun repoet laesel er valgt, og Workflows står der ikke.')
  if (!(await terminal.confirm('Passer det?'))) throw new Stop('Slet nøglen på GitHub, og kør linjen igen.')
  save(key)
  say('Nøglen er gemt.')
  say(`Skriv i kalenderen, hvornår den udløber: ${expires ?? 'om 90 dage'}.`)
}
