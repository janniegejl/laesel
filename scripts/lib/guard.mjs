// What the Git hooks in .githooks check. Messages are in Danish. Started by scripts/pre-commit.mjs.
//
// commit and merge: not on main, no private files, nothing large and no secrets in what is about to be
// saved. Types and tests are left alone, so work in progress can always be saved on a branch.
// push: never to main, and no version tags. Git lists what is being pushed on standard input.
import { dirname, join } from 'node:path'
import { KEY_FILE, LOCK_FILES, MAX_BYTES } from '../checks/public-content.mjs'
import { runCommand } from './run-command.mjs'
import { searchContents } from './safety-steps.mjs'
import { withTemporaryFolder } from './step-tools.mjs'
import { isInstalled, projectRoot } from './tools.mjs'

const ON_MAIN =
  'Der gemmes aldrig direkte på main. Lav en branch: git switch -c work/<navn>, og gem der. ' +
  'Dine ændringer følger med.'
// Git does not switch to a new branch in the middle of a merge, so this has to be done first.
const IN_MERGE = 'Start med at fortryde det påbegyndte merge: git merge --abort'
const PUSH_TO_MAIN =
  'Der pushes aldrig til main. Push din branch: git push -u origin work/<navn>, og lav en pull request.'
const VERSION_TAG =
  'Tags, der starter med v, pushes ikke herfra. Udgivelser laves af workflowet på GitHub. Push uden tagget.'

// Git tells a hook through these which repository it is about, and which index is being committed.
// With "git commit -a" that is not the usual one. runCommand leaves them out unless they are given.
const gitVariables = Object.fromEntries(Object.entries(process.env).filter(([name]) => name.startsWith('GIT_')))

const tryGit = (args, options) =>
  runCommand('git', args, { cwd: projectRoot, env: gitVariables, timeout: 30_000, ...options })

async function git(args, options) {
  const result = await tryGit(args, options)
  if (!result.ok) throw new Error(`git ${args[0]}: ${result.problem ?? result.stderr.trim()}`)
  return result.stdout
}

const names = (output) => output.split('\0').filter(Boolean)

async function branchProblems() {
  // Exit code 1 means that no branch is checked out, as in the middle of a rebase.
  const branch = await tryGit(['symbolic-ref', '-q', 'HEAD'])
  if (branch.code === 1) return []
  if (!branch.ok) throw new Error(`git symbolic-ref: ${branch.problem ?? branch.stderr.trim()}`)
  // A Mac does not tell upper and lower case apart, so a commit on "Main" moves main.
  if (branch.stdout.trim().toLowerCase() !== 'refs/heads/main') return []
  // The first commit of a new project has to be on main.
  if ((await git(['rev-list', '-n', '1', '--all'])) === '') return []
  // Exists while a merge with conflicts waits to be finished, but not yet when Git makes the commit itself.
  const isMerging = (await tryGit(['rev-parse', '-q', '--verify', 'MERGE_HEAD'])).ok
  return isMerging ? [IN_MERGE, ON_MAIN] : [ON_MAIN]
}

// The same files as .gitignore keeps out, and the file that would hide keys from gitleaks. A Mac does
// not tell upper and lower case apart. The folder's name is split, as the code must not point into it.
const FOLDER = ['pri', 'vat'].join('')
const PRIVATE = new RegExp(
  `(^|/)${FOLDER}/|(^|/)\\.env[^/]*$|(^|/)[^/]*service-account[^/]*\\.json$|(^|/)\\.gitleaksignore$`,
  'i',
)

async function privateFileProblems() {
  // The index holds both the tracked and the staged files.
  return names(await git(['ls-files', '-z', '--cached']))
    .filter((file) => PRIVATE.test(file) || KEY_FILE.test(file))
    .map((file) =>
      file.toLowerCase().endsWith('.gitleaksignore')
        ? `${file} skjuler fundne nøgler for kontrollen. Slet den.`
        : `${file} må ikke gemmes i Git. Tag den ud med: git rm --cached -- ":/${file}"`,
    )
}

/** In a linked worktree the tools are in the main folder, as Git does not copy them. */
async function findToolsFolder() {
  const own = join(projectRoot, '.tools')
  if (isInstalled('gitleaks', { target: own })) return own
  const common = await git(['rev-parse', '--path-format=absolute', '--git-common-dir'])
  return join(dirname(common.trim()), '.tools')
}

/** What is staged: the path and the object of every file that is added or changed. */
async function stagedFiles() {
  // Deleted files have nothing left to look at.
  const args = ['diff', '--cached', '--raw', '--no-abbrev', '-z', '--no-renames', '--diff-filter=d']
  const fields = names(await git(args))
  const staged = []
  for (let index = 0; index < fields.length; index += 2) {
    const [, mode, , object] = fields[index].split(' ')
    // 160000 is another repository inside this one, which has no content here.
    if (mode !== '160000') staged.push({ file: fields[index + 1], object })
  }
  return staged
}

const asInput = (files) => files.map(({ object }) => `${object}\n`).join('')

/** Large files take long to search, and the full check refuses them anyway. */
async function sizeProblems(files) {
  const answers = (await git(['cat-file', '--batch-check'], { input: asInput(files) })).split('\n')
  return files.flatMap(({ file }, index) => {
    const size = Number(answers[index].split(' ')[2])
    if (size <= MAX_BYTES || LOCK_FILES.includes(file)) return []
    return [`${file}: Filen fylder ${Math.round(size / 1000)} KB, og grænsen er ${MAX_BYTES / 1000} KB.`]
  })
}

/** The staged content itself, byte for byte, which may differ from the working copy. */
async function readStaged(files) {
  const output = await git(['cat-file', '--batch'], { input: asInput(files), binary: true })
  let start = 0
  return files.map(({ file }) => {
    // Each answer is a line "object type size", the content and a line break.
    const end = output.indexOf('\n', start)
    const size = Number(output.toString('latin1', start, end).split(' ')[2])
    const content = output.subarray(end + 1, end + 1 + size)
    if (content.length !== size) throw new Error(`could not read ${file} from git`)
    start = end + size + 2
    return { file, content }
  })
}

async function secretProblems(files) {
  return withTemporaryFolder(async (folder) => {
    const options = { project: projectRoot, toolsFolder: await findToolsFolder() }
    const found = await searchContents(await readStaged(files), folder, options)
    const broken = found.find((finding) => finding.broken)
    if (broken) throw new Error(broken.message)
    return found.map(({ file, line, message }) => `${[file, line].filter(Boolean).join(':')}: ${message}`)
  })
}

async function commitProblems() {
  const simple = [...(await branchProblems()), ...(await privateFileProblems())]
  if (simple.length > 0) return simple
  const staged = await stagedFiles()
  if (staged.length === 0) return []
  const large = await sizeProblems(staged)
  if (large.length > 0) return large
  const secrets = await secretProblems(staged)
  return secrets.length === 0 ? [] : [...secrets, 'Ret filen, kør git add på den, og gem igen.']
}

async function mergeProblems() {
  const problems = await commitProblems()
  return problems.length === 0 ? [] : [IN_MERGE, ...problems]
}

/** One line from Git: local ref, local object, remote ref, remote object. Zeros mean "none". */
function pushProblem(line) {
  const fields = line.split(' ')
  if (fields.length < 4) throw new Error(`unexpected line from git: ${line}`)
  const [localObject, remoteRef, remoteObject] = fields.slice(-3)
  if (remoteRef.startsWith('refs/tags/v')) return VERSION_TAG
  if (remoteRef !== 'refs/heads/main') return undefined
  // A new project's main has to get to GitHub once.
  const createsMain = /^0+$/.test(remoteObject) && !/^0+$/.test(localObject)
  return createsMain ? undefined : PUSH_TO_MAIN
}

async function pushProblems() {
  let input = ''
  for await (const chunk of process.stdin.setEncoding('utf8')) input += chunk
  const found = input.split('\n').filter(Boolean).map(pushProblem)
  return [...new Set(found.filter(Boolean))]
}

export const HOOKS = { commit: commitProblems, merge: mergeProblems, push: pushProblems }
