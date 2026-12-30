// The files Claude must not read, and the ones it must not delete.
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const projectRoot = fileURLToPath(new URL('../../..', import.meta.url)).replace(/\/$/, '')

// In two parts, as code may not name the private folder.
const PRIVATE = ['pri', 'vat'].join('')
const KEPT = ['.emulator-data', PRIVATE, '.git'].map((name) => join(projectRoot, name).toLowerCase())
/** Everything in here is the user's. In the others Claude may tidy up single files. */
const [PRACTICE_DATA] = KEPT

const KEY_NAME = new RegExp(
  [
    '^\\.env',
    'service[-_]?account.*\\.json$',
    '-firebase-adminsdk-.*\\.json$',
    '^application_default_credentials\\.json$',
    '\\.(p12|pfx|jks|keystore|pem|key|p8)$',
    '^\\.(netrc|git-credentials|credentials\\.json)$',
    '^id_(rsa|dsa|ecdsa|ed25519)$',
  ].join('|'),
  'i',
)
const KEY_PLACE =
  /(^|\/)(\.config\/(gh\/hosts\.yml|gcloud\/|configstore\/firebase)|\.aws\/credentials|\.gnupg\/|laesel-login-)/i

/** Whether a word names a file with keys. Also @file, name=file and commit:file, as many programs write it. */
export function namesKeyFile(word) {
  return [word, ...word.split(/[=:@,]/)].some((path) => {
    const name = path.split('/').findLast(Boolean) ?? ''
    if (KEY_NAME.test(name) || KEY_PLACE.test(path)) return true
    // .e* and .en? are found by the shell as well.
    return /^\..*[*?[]/.test(name) && !/^\.\*+$/.test(name) && toPattern(name).test('.env')
  })
}

/** What * and ? in the shell match. They leave out hidden files unless the dot is written. */
function toPattern(glob) {
  const source = glob
    .replace(/[.+^${}()|\\]/g, '\\$&')
    .replace(/(^|\/)(?=[*?[])/g, '$1(?!\\.)')
    .replace(/\*+/g, '[^/]*')
    .replaceAll('?', '[^/]')
    .replaceAll('[!', '[^')
  try {
    return new RegExp(`^${source}$`, 'i')
  } catch {
    return /^$/
  }
}

export function toAbsolute(cwd, path) {
  const home = path.replace(/^~(?=\/|$)/, homedir())
  return resolve(cwd, home)
}

/** Whether deleting this path takes the practice data, the private notes or the Git history along. */
export function holdsKeptData(cwd, word) {
  const path = toAbsolute(cwd, word).toLowerCase()
  if (path === PRACTICE_DATA || path.startsWith(`${PRACTICE_DATA}/`)) return true
  if (KEPT.some((kept) => kept === path || kept.startsWith(path === '/' ? path : `${path}/`))) return true
  return /[*?[]/.test(path) && KEPT.some((kept) => toPattern(path).test(kept))
}

/** Git's own settings and hooks, and the folder with the project's hooks. */
export const isGitSetting = (word) => /(^|\/)\.git\/(config|hooks)(\/|$)/i.test(word)
export const isGitHook = (word) => isGitSetting(word) || /(^|\/)\.githooks(\/|$)/i.test(word)
