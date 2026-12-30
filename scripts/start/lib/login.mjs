// Jannie's own login, which may change the locks. Claude must never have it, so it lives in a folder of its own
// for as long as the script runs. It is not in the keychain, and GitHub is told to forget it afterwards.
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Stop } from '../../lib/github.mjs'
import { withoutTokens } from './gh.mjs'

const APPS_PAGE = 'https://github.com/settings/applications'

const FOLDER = 'laesel-login-'
const HOW_TO_CLOSE = `Luk det hos GitHub: tryk Revoke ved "GitHub CLI" på ${APPS_PAGE}`

/** Whether GitHub itself refuses the login now. It goes in as text, as other programs can read arguments. */
function isRefused(token, run) {
  const ask = `url = "https://api.github.com/user"\nheader = "Authorization: Bearer ${token}"\n`
  const args = ['--config', '-', '--silent', '--max-time', '20', '--output', '/dev/null', '--write-out', '%{http_code}']
  return run('curl', args, { input: ask, encoding: 'utf8' }).stdout === '401'
}

const tokenIn = (folder) => {
  try {
    return /oauth_token:\s*(\S+)/.exec(readFileSync(join(folder, 'hosts.yml'), 'utf8'))?.[1]
  } catch {
    return undefined
  }
}

export function borrowLogin({ terminal, env = process.env, run = spawnSync, onExit = process, place = tmpdir() }) {
  // Left behind if the Mac lost its power in the middle.
  for (const old of readdirSync(place).filter((name) => name.startsWith(FOLDER))) {
    rmSync(join(place, old), { recursive: true, force: true })
    terminal.say(`Et login fra en afbrudt kørsel er slettet her. ${HOW_TO_CLOSE}`)
  }
  const folder = mkdtempSync(join(place, FOLDER))
  // gh may offer to set up Git too. That must not reach her real settings.
  const own = { ...withoutTokens(env), GH_CONFIG_DIR: folder, GIT_CONFIG_GLOBAL: join(folder, 'gitconfig') }
  let isLoggedIn = false
  let isClosed

  /** Gives whether GitHub has closed it, and not only this Mac. */
  function giveBack() {
    if (isClosed !== undefined) return isClosed
    const token = tokenIn(folder)
    run('gh', ['auth', 'logout', '--hostname', 'github.com'], { env: own, encoding: 'utf8' })
    rmSync(folder, { recursive: true, force: true })
    isClosed = token ? isRefused(token, run) : !isLoggedIn
    terminal.say(
      isClosed ? 'Dit fulde login er lukket igen, også hos GitHub.' : `Dit login er slettet her. ${HOW_TO_CLOSE}`,
    )
    return isClosed
  }

  onExit.once('exit', giveBack)
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) onExit.once(signal, () => onExit.exit(1))

  terminal.say(
    'Log ind på GitHub som dig selv i browseren. Scriptet skal bruge det til låsene og lukker det til sidst.',
  )
  const options = [
    '--hostname',
    'github.com',
    '--web',
    '--git-protocol',
    'https',
    '--skip-ssh-key',
    '--insecure-storage',
  ]
  const { status } = run('gh', ['auth', 'login', ...options], { env: own, stdio: 'inherit' })
  if (status !== 0) {
    giveBack()
    throw new Stop('Login til GitHub lykkedes ikke. Kør linjen igen.')
  }
  isLoggedIn = true
  return { env: own, giveBack }
}
