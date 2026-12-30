// What Claude may not do with Git. See refusals.mjs for the reasons.
import { isBranch, openBranch } from './branches.mjs'
import { UNKNOWN, readOptions } from './options.mjs'
import { holdsKeptData, toAbsolute } from './paths.mjs'
import { REFUSALS } from './refusals.mjs'

const GLOBAL_VALUES = ['-C', '-c', '--git-dir', '--work-tree', '--namespace', '--config-env', '--exec-path']
const MESSAGE_VALUES = [
  '-m',
  '--message',
  '-F',
  '--file',
  '-C',
  '-c',
  '-t',
  '--template',
  '--author',
  '--date',
  '--fixup',
]
// Settings that move a push, start a program or switch a check off.
const RISKY_SETTING = /^(core\.(hookspath|sshcommand|fsmonitor)|alias\.|push\.|remote\.|branch\.|include|url\.)/i
const NO_VERIFY = /^--no-veri?f?y?$/

const isMain = (name = '') => /^\+?(refs\/)?(heads\/)?main$/i.test(name)

/** The branch a folder is on. `state` remembers a switch earlier in the same command. */
export function currentBranch(state, folder = state.cwd) {
  state.branches[folder] ??= openBranch(folder)
  return state.branches[folder]
}

/** Words such as $(git branch --show-current), which stand for the current branch. */
export const ASKS_FOR_BRANCH =
  /^git (branch --show-current|rev-parse --abbrev-ref HEAD|symbolic-ref --short (-q )?HEAD)$/

function changesMain({ rest, has }, { state, folder }, sub) {
  if (has('--abort', '--quit')) return undefined
  // rebase <upstream> <branch> switches to the branch first.
  const branch = sub === 'rebase' && rest.length > 1 ? rest[1] : currentBranch(state, folder)
  return isMain(branch) ? REFUSALS.changeMain : undefined
}

const onMain = (options, place, sub) => changesMain(options, place, sub)

function push(options, { state, folder, hasMore }) {
  const { flags, rest, has } = options
  if (has('-f') || flags.some(({ name }) => /^--(fo|mi|al|br)/.test(name))) return REFUSALS.forcePush
  const remote = flags.some(({ name }) => name === '--repo') ? 0 : 1
  const targets = rest.slice(remote).filter((word, index, all) => word !== 'tag' && all[index - 1] !== 'tag')
  if (targets.some((target) => target.startsWith('+') || target.includes('*'))) return REFUSALS.forcePush
  if (hasMore) return REFUSALS.unclearPush
  const names = targets.length === 0 ? ['HEAD'] : targets.map((target) => target.slice(target.indexOf(':') + 1))
  // "matching": every branch that is there already.
  if (targets.includes(':')) return REFUSALS.forcePush
  const branches = names.map((name) => (/^(HEAD|@)$/.test(name) ? currentBranch(state, folder) : name))
  if (branches.some(isMain)) return REFUSALS.pushToMain
  return [...rest, ...branches].some((word) => word.includes(UNKNOWN)) ? REFUSALS.unclearPush : undefined
}

/** Follows the command to another branch, so the next part is judged by that. */
function moveTo({ flags, rest, has }, { state, folder }) {
  const created = flags.find(({ name }) =>
    ['-b', '-c', '-B', '-C', '--create', '--force-create', '--orphan'].includes(name),
  )
  if (created) {
    if (isMain(created.value) && !has('-b', '-c', '--create')) return REFUSALS.changeMain
    state.branches[folder] = created.value ?? UNKNOWN
  } else if (has('-d', '--detach')) state.branches[folder] = ''
  else if (rest.length === 1) {
    const [name] = rest
    // Otherwise it is a file that is brought back. A new branch from GitHub is not here yet, and is not main.
    if (isMain(name) || isBranch(folder, name)) state.branches[folder] = name
  }
  return undefined
}

function pull(options, place) {
  const others = options.rest.slice(1).filter((name) => !isMain(name))
  return others.length > 0 ? changesMain(options, place) : undefined
}

const reset = (options, place) =>
  options.flags.some(({ name }) => /^--ha/.test(name)) ? onMain(options, place) : undefined

function branch({ rest, has }) {
  const changes = has('-f', '-d', '-D', '-m', '-M', '-C', '--force', '--delete', '--move')
  return changes && rest.some(isMain) ? REFUSALS.changeMain : undefined
}

function config({ flags, rest }) {
  const reads = [
    '--get',
    '--get-all',
    '--get-regexp',
    '--get-urlmatch',
    '--list',
    '-l',
    '--show-origin',
    '--show-scope',
  ]
  const writes = [
    '--add',
    '--unset',
    '--unset-all',
    '--replace-all',
    '--rename-section',
    '--remove-section',
    '--edit',
    '-e',
  ]
  if (flags.some(({ name }) => writes.includes(name))) return REFUSALS.gitConfig
  if (flags.some(({ name }) => reads.includes(name)) || ['get', 'list'].includes(rest[0])) return undefined
  const isNewForm = ['set', 'unset', 'edit', 'rename-section', 'remove-section'].includes(rest[0])
  return isNewForm || rest.length > 1 ? REFUSALS.gitConfig : undefined
}

/** -x also takes what Git ignores: the practice data and the private notes. */
function clean({ rest, has }, { folder }) {
  if (!has('-x', '-X') || has('-n', '--dry-run')) return undefined
  const paths = rest.length === 0 ? ['.'] : rest
  return paths.some((path) => holdsKeptData(folder, path)) ? REFUSALS.keptData : undefined
}

const stash = ({ rest, has }) =>
  has('-a', '--all') && ['push', 'save', undefined].includes(rest[0]) ? REFUSALS.keptData : undefined

const updateRef = ({ rest }) => (rest.some(isMain) ? REFUSALS.changeMain : undefined)

const SWITCH_VALUES = ['-b', '-B', '-c', '-C', '--create', '--force-create', '--orphan']
/** Each has a rule and how its options are read. */
const RULES = {
  push: { rule: push, valued: ['-o', '--push-option', '--repo', '--receive-pack', '--exec'] },
  merge: { rule: onMain, valued: ['-m', '-F', '--file', '-s', '--strategy', '-X', '--strategy-option'] },
  'cherry-pick': { rule: onMain, valued: ['-m', '--mainline', '-X'] },
  revert: { rule: onMain, valued: ['-m', '--mainline', '-X'] },
  am: { rule: onMain },
  rebase: { rule: onMain, valued: ['-x', '--exec', '--onto', '-s', '-X', '--strategy'] },
  pull: { rule: pull, valued: ['-s', '-X', '--strategy'] },
  reset: { rule: reset },
  switch: { rule: moveTo, valued: SWITCH_VALUES },
  checkout: { rule: moveTo, valued: SWITCH_VALUES },
  branch: { rule: branch, valued: ['-u', '--set-upstream-to', '--contains', '--merged', '--format', '--sort'] },
  config: { rule: config, valued: ['-f', '--file', '--type', '--default', '--blob'] },
  clean: { rule: clean, valued: ['-e', '--exclude'] },
  stash: { rule: stash, valued: ['-m', '--message'] },
  'update-ref': { rule: updateRef, valued: ['-m'] },
}

/** Splits "git -C folder -c name=value push origin" into its parts. */
export function readGit(words, cwd) {
  const settings = []
  let folder = cwd
  let index = 1
  while (words[index]?.startsWith('-')) {
    const [name, attached] = words[index].split(/=([\s\S]*)/)
    const isInNextWord = attached === undefined && GLOBAL_VALUES.includes(name)
    const value = isInNextWord ? words[index + 1] : attached
    index += isInNextWord ? 2 : 1
    if (name === '-C' && value) folder = toAbsolute(folder, value)
    if (name === '-c' || name === '--config-env') settings.push(value ?? '')
  }
  return { settings, folder, sub: words[index], args: words.slice(index + 1) }
}

export function checkGit(words, { state, hasMore, environment }) {
  const { settings, folder, sub, args } = readGit(words, state.cwd)
  if (environment.some((name) => name.startsWith('GIT_CONFIG'))) return REFUSALS.gitConfig
  if (settings.some((setting) => RISKY_SETTING.test(setting))) return REFUSALS.gitConfig
  if (!sub) return undefined

  const { rule, valued } = RULES[sub] ?? {}
  const options = readOptions(args, { valued: valued ?? MESSAGE_VALUES, attached: ['-S', '-u'] })
  const skips = options.flags.some(({ name }) => NO_VERIFY.test(name)) || (sub === 'commit' && options.has('-n'))
  if (skips) return REFUSALS.noVerify
  return rule?.(options, { state, folder, hasMore }, sub)
}
