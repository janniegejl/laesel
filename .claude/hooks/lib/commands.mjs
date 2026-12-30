// Finds out whether a shell command does something Claude may not do. Every program the command starts is
// looked at on its own, also inside $( ), bash -c, env, xargs and RTK. It is a help and not a lock: the
// lock is on GitHub. Text that cannot be read is only refused when it mentions something forbidden.
import { isAbsolute } from 'node:path'
import { ASKS_FOR_BRANCH, checkGit, currentBranch, readGit } from './git-rules.mjs'
import { UNKNOWN, programName, readOptions } from './options.mjs'
import { holdsKeptData, isGitHook, isGitSetting, namesKeyFile, toAbsolute } from './paths.mjs'
import { REFUSALS } from './refusals.mjs'
import { parseShell } from './shell.mjs'
import { checkCurl, checkFirebase, checkGh, checkGoogle, checkKeychain } from './tool-rules.mjs'

const MAX_DEPTH = 6

const FORBIDDEN = [
  /\bgit\b[^\n;&|]*\bpush\b[^\n;&|]*(\bmain\b|\s--(force|mirror|all)|\s-f\b)/i,
  /\bgit\b[^\n;&|]*(--no-verify|core\.hookspath)/i,
  /\bfirebase(-tools)?(@\S+)?\s([^\n;&|]*\s)?(login|deploy)\b/i,
  /\bgh\s+auth\s+(login|refresh|token)\b/i,
  /\bgh\s+api\b[^\n;&|]*(PUT|PATCH|POST|DELETE)\b/i,
  /\b(rm|rmtree|rmSync|unlink)\b[^\n;&|]*\.emulator-data/i,
  /\bsetup-(lars|jannie)\.(mjs|sh)\b/i,
]
/** They change locks, logins and who owns the app. They also refuse by themselves without a person at a terminal. */
const FOR_PEOPLE = /\bsetup-(lars|jannie)\.(mjs|sh)\b|\bgoogle-(project|access)\.sh\b|\bstart\/lib\/\w+\.mjs\b/i
/** Programs that only read or change files. Any other may start them, also through a terminal of its own. */
const LEAVES_ALONE = new Set(
  `cat head tail less wc ls stat diff cmp grep egrep fgrep rg sed awk jq find for echo printf test [ [[ git gh
  eslint prettier vitest shellcheck rm mv chmod touch`.split(/\s+/),
)
const KEY_MENTION = /(?<![\w)\]])\.env\b|service-?account[\w-]*\.json/i

/** For text that is not split into words: a script in another language, or a broken command. */
function mentionsForbidden(text) {
  // ['push', 'origin', 'main'] in code reads as the same words.
  const plain = text.replace(/['"`,[\](){}]+/g, ' ')
  return FORBIDDEN.some((pattern) => pattern.test(plain))
}

/** "$(command -v gh)" is gh, only without an alias or a shortened output. */
const ASKS_FOR_PROGRAM = /^(?:command -v|which(?: -a)?|type -[pP]|whence -p) ["']?([\w./-]+)["']?(?: 2>\/dev\/null)?$/

const SHELLS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh', 'fish'])
/** The option each language takes code from. */
const LANGUAGES = {
  node: ['-e', '--eval', '-p', '--print', '-pe'],
  deno: ['eval'],
  bun: ['-e', '--eval'],
  python: ['-c'],
  python3: ['-c'],
  perl: ['-e', '-E'],
  ruby: ['-e'],
  osascript: ['-e'],
}
const STARTS_PROGRAMS = /exec|spawn|system|popen|subprocess|do shell script|rmSync|rmtree|unlink|remove/i

/** Programs that start the program after them. `valued`: their options with a value in the next word. */
const WRAPPERS = {
  command: {},
  builtin: {},
  noglob: {},
  nocorrect: {},
  nohup: {},
  setsid: {},
  time: { valued: ['-f', '-o'] },
  exec: { valued: ['-a'] },
  nice: { valued: ['-n'] },
  caffeinate: { valued: ['-t', '-w'] },
  stdbuf: { valued: ['-i', '-o', '-e'] },
  sudo: { valued: ['-u', '-g', '-h', '-p'] },
  timeout: { valued: ['-s', '-k', '--signal', '--kill-after'], skip: 1 },
  gtimeout: { valued: ['-s', '-k', '--signal', '--kill-after'], skip: 1 },
  env: { valued: ['-u', '--unset', '-C', '--chdir'] },
  xargs: { valued: ['-I', '-n', '-P', '-L', '-s', '-d', '-E', '-a', '-J', '-R'], hasMore: true },
}
/** RTK runs the program after these words. Without one of them the next word is the program. */
const RTK_WORDS = new Set(['proxy', 'bypass', 'run', 'err', 'test', 'summary'])
const RUNNERS = new Set(['npx', 'bunx', 'pnpx'])
const PACKAGE_MANAGERS = new Set(['npm', 'pnpm', 'yarn', 'bun'])

/** These do not read the files they are given, or their first word is a pattern and not a file. */
const NOT_READING = new Set(
  'echo printf ls test [ [[ stat rm rmdir trash unlink touch mkdir which find for case basename dirname gh'.split(' '),
)
const PATTERN_FIRST = new Set(['grep', 'egrep', 'fgrep', 'rg', 'ag', 'sed', 'awk', 'jq', 'perl'])
const GIT_NOT_READING = new Set(['check-ignore', 'ls-files', 'status', 'rm', 'log', 'commit', 'tag', 'config'])

const DELETING = new Set(['rm', 'rmdir', 'unlink', 'trash', 'srm', 'shred'])
const CHANGING = new Set(['rm', 'mv', 'cp', 'tee', 'ln', 'chmod', 'truncate', 'trash', 'unlink', 'install'])

/** The words of an inner command, after what stands in front of it. */
function skipOptions(words, { valued = [], skip = 0 }) {
  let index = 1
  while (words[index]?.startsWith('-') && words[index] !== '-') {
    if (words[index] === '--') {
      index += 1
      break
    }
    index += valued.includes(words[index]) ? 2 : 1
  }
  return words.slice(index + skip)
}

/** "firebase-tools@16.0.1" and node_modules/firebase-tools/lib/bin/firebase.js are both firebase. */
function namePackage(words) {
  const [first = '', ...rest] = words
  // The first letter is left alone, as in @scope/name@1.0.0.
  const version = first.indexOf('@', 1)
  const name = version < 0 ? first : first.slice(0, version)
  return [name === 'firebase-tools' ? 'firebase' : name, ...rest]
}

/** What stands between -exec and ; or + */
const startedByFind = (filters) =>
  filters.flatMap((filter, index) => {
    if (!/^-(exec|execdir|ok|okdir)$/.test(filter)) return []
    const inner = filters.slice(index + 1)
    const end = inner.findIndex((word) => word === ';' || word === '+')
    return [end < 0 ? inner : inner.slice(0, end)]
  })

/** What stands behind a wrapper such as npx is judged by itself. */
const startsForPeople = ([name, ...rest], path) =>
  FOR_PEOPLE.test(path) ||
  (!LEAVES_ALONE.has(name) &&
    !(name in WRAPPERS || name === 'rtk' || RUNNERS.has(name) || PACKAGE_MANAGERS.has(name)) &&
    rest.some((word) => FOR_PEOPLE.test(word)))

class Checker {
  constructor(state, depth) {
    this.state = state
    this.depth = depth
  }

  /** A command inside another, such as in bash -c. */
  checkText(text) {
    if (this.depth >= MAX_DEPTH || text.includes(UNKNOWN)) {
      return mentionsForbidden(text) ? REFUSALS.unreadable : undefined
    }
    return check(text, this.state, this.depth + 1)
  }

  resolve(word) {
    return word.parts
      .map(({ text, variable, source }) => {
        if (text !== undefined) return text
        if (variable !== undefined) return this.state.variables[variable] ?? UNKNOWN
        const program = ASKS_FOR_PROGRAM.exec(source ?? '')?.[1]
        if (program) return program
        // In a new repository or outside one there is no branch.
        return ASKS_FOR_BRANCH.test(source ?? '') ? currentBranch(this.state) || UNKNOWN : UNKNOWN
      })
      .join('')
  }

  checkCommand(command, wholeText) {
    const values = command.assignments.map(({ name, value }) => [name, this.resolve(value)])
    const words = command.words.map((word) => this.resolve(word))
    if (words.length === 0) Object.assign(this.state.variables, Object.fromEntries(values))
    const context = { ...command, wholeText, environment: values.map(([name]) => name), hasMore: false }
    return this.checkRedirects(command) ?? this.checkWords(words, context)
  }

  checkRedirects({ redirects }) {
    for (const { operator, target } of redirects) {
      const path = this.resolve(target)
      if (operator === '<' && namesKeyFile(path)) return REFUSALS.keyFile
      if (operator !== '<' && isGitHook(path)) return REFUSALS.gitConfig
    }
    return undefined
  }

  checkWords(given, context) {
    // The rest of a name that is only known later may still say what it is about.
    if (given[0]?.includes(UNKNOWN)) return this.checkUnknown(given, context)
    if (given.length === 0 || given[0] === '') return undefined
    const words = [programName(given[0]), ...given.slice(1)]
    const [name] = words
    if (name === 'command' && /^-[vV]/.test(words[1] ?? '')) return undefined
    if (startsForPeople(words, given[0])) return REFUSALS.forPeople
    if (name in WRAPPERS) return this.checkWrapped(words, context)
    if (name === 'rtk') return this.checkRtk(words, context)
    if (RUNNERS.has(name) || PACKAGE_MANAGERS.has(name)) return this.checkRunner(words, context)
    if (name === 'eval') return this.checkText(words.slice(1).join(' '))
    if (SHELLS.has(name)) return this.checkShell(words, context)
    if (name === 'node' && /firebase-tools\/.*firebase(\.js)?$/.test(words[1] ?? '')) {
      return checkFirebase(words.slice(1))
    }
    if (name in LANGUAGES) return this.checkLanguage(words, context) ?? this.checkFiles(words)
    return this.checkProgram(words, context) ?? this.checkFiles(words)
  }

  /** A program that is only known when it runs is judged as if it were each of those with rules. */
  checkUnknown([, ...rest], context) {
    const asFirebase = rest.some((word) => /^(login|deploy)(:|$)/.test(word))
    const isRefused =
      asFirebase || ['git', 'gh', 'gcloud'].some((name) => this.checkProgram([name, ...rest], context) !== undefined)
    return isRefused || mentionsForbidden(context.wholeText) ? REFUSALS.unreadable : this.checkFiles(['', ...rest])
  }

  checkWrapped(words, context) {
    const { hasMore = context.hasMore, ...options } = WRAPPERS[words[0]]
    if (words[0] !== 'env') return this.checkWords(skipOptions(words, options), { ...context, hasMore })
    const text = /^(-S|--split-string)$/.test(words[1] ?? '') && words[2]
    if (text) return this.checkText(text)
    const rest = skipOptions(words, options)
    const start = rest.findIndex((word) => !/^\w+=/.test(word))
    const names = (start < 0 ? rest : rest.slice(0, start)).map((word) => word.split('=')[0])
    return this.checkWords(start < 0 ? [] : rest.slice(start), {
      ...context,
      environment: [...context.environment, ...names],
    })
  }

  checkRtk(words, context) {
    const rest = skipOptions(words, {})
    if (!RTK_WORDS.has(rest[0])) return this.checkWords(rest, context)
    if (rest[1] === '-c' || rest[1] === '--command') return this.checkText(rest[2] ?? '')
    const inner = skipOptions(rest, {})
    // A whole command may also stand as one word.
    return inner.length === 1 && /\s/.test(inner[0]) ? this.checkText(inner[0]) : this.checkWords(inner, context)
  }

  /** npx firebase, npm exec -- firebase, yarn firebase */
  checkRunner(words, context) {
    let rest = skipOptions(words, { valued: ['-p', '--package'] })
    const text = readOptions(words.slice(1), { valued: ['-c', '--call'] }).flags.find(({ name }) =>
      ['-c', '--call'].includes(name),
    )
    if (text?.value) return this.checkText(text.value)
    if (PACKAGE_MANAGERS.has(words[0])) {
      if (['exec', 'x', 'dlx'].includes(rest[0])) rest = skipOptions(rest, { valued: ['-p', '--package'] })
      // "npm run deploy" is a script of the project, and "npm test" is not the program test.
      else if (words[0] === 'npm' || rest[0] !== 'firebase') return undefined
    }
    return this.checkWords(namePackage(rest), context)
  }

  checkShell(words, { input, isPiped, wholeText }) {
    const { flags, rest } = readOptions(words.slice(1), { valued: ['-c', '-o', '-O', '--rcfile', '--init-file'] })
    const code = flags.find(({ name }) => name === '-c')
    if (code) return this.checkText(code.value ?? '')
    if (rest.length > 0) return rest.some(namesKeyFile) ? REFUSALS.keyFile : undefined
    if (input !== undefined) return this.checkText(input)
    // echo "git push origin main" | sh
    return isPiped && mentionsForbidden(wholeText) ? REFUSALS.unreadable : undefined
  }

  checkLanguage(words, { input }) {
    const at = words.findIndex((word) => LANGUAGES[words[0]].includes(word))
    const code = at > 0 ? words[at + 1] : input
    if (!code) return undefined
    if (FOR_PEOPLE.test(code)) return REFUSALS.forPeople
    if (KEY_MENTION.test(code) && /read|open|load|cat /i.test(code)) return REFUSALS.keyFile
    return STARTS_PROGRAMS.test(code) && mentionsForbidden(code) ? REFUSALS.unreadable : undefined
  }

  checkProgram(words, context) {
    const { state } = this
    const [name, ...rest] = words
    if (name === 'cd' || name === 'pushd') {
      const target = rest.find((word) => !word.startsWith('-')) ?? '~'
      if (!target.includes(UNKNOWN)) state.cwd = toAbsolute(state.cwd, target)
      return undefined
    }
    if (['export', 'declare', 'local', 'readonly', 'typeset'].includes(name)) {
      this.remember(rest)
      return undefined
    }
    if (name === 'git') return this.checkGitCommand(words, context)
    if (name === 'gh') return checkGh(words)
    if (name === 'firebase') return checkFirebase(words)
    if (name === 'gcloud') return checkGoogle(words)
    if (name === 'security') return checkKeychain(words)
    if (name === 'curl' || name === 'wget') return checkCurl(words)
    if (name === 'find') return this.checkFind(rest, context)
    return this.checkChange(name, rest)
  }

  checkGitCommand(words, context) {
    const { sub } = readGit(words, this.state.cwd)
    if (sub?.includes(UNKNOWN)) return mentionsForbidden(words.join(' ')) ? REFUSALS.unreadable : undefined
    const environment = [...context.environment, ...this.state.exported]
    return checkGit(words, { state: this.state, hasMore: context.hasMore, environment })
  }

  /** export NAME=value */
  remember(words) {
    for (const word of words.filter((word) => word.includes('='))) {
      const [name, value] = word.split(/=([\s\S]*)/)
      this.state.variables[name] = value
      this.state.exported = [...this.state.exported, name]
    }
  }

  /** Deleting the user's own data, and changing Git's settings by hand. */
  checkChange(name, words) {
    const paths = words.filter((word) => !word.startsWith('-'))
    if (DELETING.has(name) && paths.some((path) => this.isKept(path))) return REFUSALS.keptData
    const writes = CHANGING.has(name) || (name === 'sed' && words.some((word) => /^(-i|--in-place)/.test(word)))
    if (!writes) return undefined
    // Copying a hook out, or making it executable again, is fine.
    const changed = name === 'cp' ? paths.slice(-1) : paths
    const isRepair = name === 'chmod' && /\+x|^7/.test(paths[0] ?? '')
    const isSetting = ['rm', 'mv', 'chmod', 'unlink', 'trash'].includes(name) ? isGitHook : isGitSetting
    return !isRepair && changed.some(isSetting) ? REFUSALS.gitConfig : undefined
  }

  isKept(path) {
    if (!path.includes(UNKNOWN)) return holdsKeptData(this.state.cwd, path)
    return path.includes('.emulator-data')
  }

  /** find ... -exec program {} ; and find ... -delete */
  checkFind(words, context) {
    const start = words.findIndex((word) => word.startsWith('-') || word === '(' || word === '!')
    const folders = words.slice(0, start < 0 ? undefined : start)
    const filters = start < 0 ? [] : words.slice(start)
    const isLimited = filters.some((word) => /^-(i?name|i?path|i?regex)$/.test(word))
    for (const inner of startedByFind(filters)) {
      const program = programName(inner[0] ?? '')
      if (DELETING.has(program) && this.takesKept(folders, filters, isLimited)) return REFUSALS.keptData
      if (!NOT_READING.has(program) && filters.some(namesKeyFile)) return REFUSALS.keyFile
      const found = this.checkWords(inner, { ...context, hasMore: true })
      if (found) return found
    }
    const deletes = filters.includes('-delete')
    return deletes && this.takesKept(folders, filters, isLimited) ? REFUSALS.keptData : undefined
  }

  /** With a name to look for, only a search inside the practice data itself, or for it, is stopped. */
  takesKept(folders, filters, isLimited) {
    const places = folders.length === 0 ? ['.'] : folders
    if (!isLimited) return places.some((path) => this.isKept(path))
    return [...places, ...filters].some((word) => word.includes('.emulator-data'))
  }

  /** Whether a program is given a file with keys to read. */
  checkFiles(words) {
    const [name, ...rest] = words
    if (NOT_READING.has(name)) return undefined
    if (name === 'git') {
      const { sub, args } = readGit(words, this.state.cwd)
      if (GIT_NOT_READING.has(sub)) return undefined
      return args.some(namesKeyFile) ? REFUSALS.keyFile : undefined
    }
    const files = [...rest]
    if (PATTERN_FIRST.has(name) && !rest.some((word) => /^(-e|-f|--regexp|--file)/.test(word))) {
      files.splice(
        files.findIndex((word) => !word.startsWith('-')),
        1,
      )
    }
    return files.some(namesKeyFile) ? REFUSALS.keyFile : undefined
  }
}

const copyOf = (state) => ({ ...state, variables: { ...state.variables }, branches: { ...state.branches } })

function check(text, state, depth) {
  let commands
  try {
    commands = parseShell(text)
  } catch {
    return mentionsForbidden(text) ? REFUSALS.unreadable : undefined
  }
  const outside = []
  let checker = new Checker(state, depth)
  for (const found of commands) {
    if (found.type === 'enter') {
      outside.push(checker)
      checker = new Checker(copyOf(checker.state), depth)
    } else if (found.type === 'leave') checker = outside.pop()
    else {
      const refused = checker.checkCommand(found, text)
      if (refused) return refused
    }
  }
  return undefined
}

/** The reason to refuse the command, or undefined. */
export function refuseCommand(text, cwd) {
  if (!isAbsolute(cwd)) throw new Error(`not a full path: ${cwd}`)
  return check(text, { cwd, variables: {}, branches: {}, exported: [] }, 0)
}
