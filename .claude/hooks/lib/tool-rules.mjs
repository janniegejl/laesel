// What Claude may not do with gh, Firebase, Google's tools and curl. See refusals.mjs for the reasons.
import { readOptions } from './options.mjs'
import { REFUSALS } from './refusals.mjs'

const LOCKS = /protection|rulesets?\b|environments|pending_deployments|deployment_protection_rule/i
const LOCK_MUTATIONS = /mutation[\s\S]*(BranchProtection|Ruleset|Environment|approveDeployments|bypass)/i
const SETTINGS = /(^|\/)(actions\/(secrets|variables|permissions)|collaborators|keys|hooks)(\/|$|\?)/i

const API_VALUES = ['-X', '--method', '-f', '--raw-field', '-F', '--field', '--input', '-H', '--header', '-q', '--jq']
const FIELDS = ['-f', '--raw-field', '-F', '--field', '--input']

function checkApi(args) {
  const { flags, rest, has } = readOptions(args, {
    valued: [...API_VALUES, '-t', '--template', '--hostname', '--cache'],
  })
  const method = flags.findLast(({ name }) => name === '-X' || name === '--method')?.value
  const isReading = (method ?? (has(...FIELDS) ? 'POST' : 'GET')).toUpperCase() === 'GET'
  if (rest[0] === 'graphql') {
    return flags.some(({ value }) => LOCK_MUTATIONS.test(value ?? '')) ? REFUSALS.githubLocks : undefined
  }
  if (isReading) return undefined
  if (rest.some((path) => LOCKS.test(path))) return REFUSALS.githubLocks
  return rest.some((path) => SETTINGS.test(path)) ? REFUSALS.githubSettings : undefined
}

const PR_VALUES = ['-b', '--body', '-F', '--body-file', '-t', '--subject', '-R', '--repo', '--match-head-commit', '-A']

export function checkGh(words) {
  const first = readOptions(words.slice(1), { valued: ['-R', '--repo', '--hostname'] })
  const [group, action] = first.rest
  const args = words.slice(words.indexOf(group) + 1)
  if (group === 'api') return checkApi(args)
  if (group === 'auth') {
    const shows = action === 'status' && first.has('-t', '--show-token')
    return shows || !['status', undefined].includes(action) ? REFUSALS.githubLogin : undefined
  }
  if (group === 'pr') {
    const options = readOptions(args, { valued: PR_VALUES })
    const approves = action === 'review' && options.has('-a', '--approve')
    return approves || (action === 'merge' && options.has('--admin')) ? REFUSALS.githubLocks : undefined
  }
  const reads = ['list', 'view', 'get', 'check', 'clone', undefined].includes(action)
  if (['secret', 'variable', 'repo', 'ssh-key', 'gpg-key', 'alias', 'extension'].includes(group) && !reads) {
    return REFUSALS.githubSettings
  }
  return group === 'workflow' && action === 'disable' ? REFUSALS.githubSettings : undefined
}

/** The same request without gh. */
export function checkCurl(words) {
  const isGitHub = words.some((word) => /api\.github\.com/i.test(word) && (LOCKS.test(word) || SETTINGS.test(word)))
  if (!isGitHub) return undefined
  const { flags } = readOptions(words.slice(1), { valued: ['-X', '--request', '-d', '--data', '-H', '--header'] })
  const method = flags.find(({ name }) => name === '-X' || name === '--request')?.value
  const sends = flags.some(({ name }) => /^(-d|-T|--data.*|--json|--upload-file|--post-data)$/.test(name))
  return sends || (method && method.toUpperCase() !== 'GET') ? REFUSALS.githubLocks : undefined
}

/** Only what works on this machine alone. A new command in Firebase is refused until it is added here. */
const LOCAL_FIREBASE = /^(emulators:|setup:emulators:|help$|logout$)/

export function checkFirebase(words) {
  const { rest } = readOptions(words.slice(1), {
    valued: ['-P', '--project', '-c', '--config', '--account', '--token'],
  })
  return rest.length === 0 || LOCAL_FIREBASE.test(rest[0]) ? undefined : REFUSALS.firebase
}

export function checkGoogle(words) {
  return words.includes('auth') || words.includes('login') ? REFUSALS.googleLogin : undefined
}

/** The Mac's own store of keys, where gh and Git keep theirs. */
export function checkKeychain(words) {
  return /^(find-.*password|dump-keychain|export|find-(key|identity))$/.test(words[1] ?? '')
    ? REFUSALS.keyFile
    : undefined
}

/**
 * Reading tools only. None of them works without a login (tried 2026-12-30), so the server is not in
 * .mcp.json. The list still holds if somebody has it from elsewhere.
 */
const FIREBASE_READING = [
  'developerknowledge_search_documents',
  'developerknowledge_get_documents',
  'firebase_validate_security_rules',
]

export function checkTool(name) {
  // mcp__<server>__<tool>, where the server from a plugin is called plugin_<plugin>_<server>.
  const [, server = '', ...rest] = name.split('__')
  if (!/firebase/i.test(server)) return undefined
  return FIREBASE_READING.includes(rest.join('__')) ? undefined : REFUSALS.firebaseTool
}
