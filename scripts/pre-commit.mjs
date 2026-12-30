// What the Git hooks in .githooks check. Messages are in Danish.
// node scripts/pre-commit.mjs commit | push
//
// commit: not on main, no private files, no secrets in what is about to be saved. Types and tests are
// left alone, so work in progress can always be saved on a branch.
// push: never to main, and no version tags. Git lists what is being pushed on standard input.
import { mkdir } from 'node:fs/promises'
import { dirname, join, sep } from 'node:path'
import { searchForSecrets } from './lib/safety-steps.mjs'
import { runCommand } from './lib/run-command.mjs'
import { withTemporaryFolder } from './lib/step-tools.mjs'
import { isInstalled, projectRoot } from './lib/tools.mjs'

const ON_MAIN =
  'Der gemmes aldrig direkte på main. Lav en branch: git switch -c work/<navn>, og gem der. ' +
  'Dine ændringer følger med.'
const PUSH_TO_MAIN =
  'Der pushes aldrig til main. Push din branch: git push -u origin work/<navn>, og lav en pull request.'
const VERSION_TAG =
  'Tags, der starter med v, pushes ikke herfra. Udgivelser laves af workflowet på GitHub. Push uden tagget.'

// Git tells a hook through these which repository it is about, and which index is being committed.
// With "git commit -a" that is not the usual one. runCommand leaves them out unless they are given.
const gitVariables = Object.fromEntries(Object.entries(process.env).filter(([name]) => name.startsWith('GIT_')))

const tryGit = (...args) => runCommand('git', args, { cwd: projectRoot, env: gitVariables, timeout: 30_000 })

async function git(...args) {
  const result = await tryGit(...args)
  if (!result.ok) throw new Error(`git ${args[0]}: ${result.problem ?? result.stderr.trim()}`)
  return result.stdout
}

const names = (output) => output.split('\0').filter(Boolean)

async function branchProblems() {
  // Exit code 1 means that no branch is checked out, as in the middle of a rebase.
  const branch = await tryGit('symbolic-ref', '-q', 'HEAD')
  if (branch.code === 1) return []
  if (!branch.ok) throw new Error(`git symbolic-ref: ${branch.problem ?? branch.stderr.trim()}`)
  // A Mac does not tell upper and lower case apart, so a commit on "Main" moves main.
  if (branch.stdout.trim().toLowerCase() !== 'refs/heads/main') return []
  // The first commit of a new project has to be on main.
  return (await git('rev-list', '-n', '1', '--all')) === '' ? [] : [ON_MAIN]
}

// The same files as .gitignore keeps out, and the file that would hide keys from gitleaks. A Mac does
// not tell upper and lower case apart. The folder's name is split, as the code must not point into it.
const FOLDER = ['pri', 'vat'].join('')
const PRIVATE = new RegExp(`(^|/)${FOLDER}/|(^|/)\\.env[^/]*$|(^|/)\\.gitleaksignore$`, 'i')

async function privateFileProblems() {
  // The index holds both the tracked and the staged files.
  return names(await git('ls-files', '-z', '--cached'))
    .filter((file) => PRIVATE.test(file))
    .map((file) =>
      file.toLowerCase().endsWith('.gitleaksignore')
        ? `${file} skjuler fundne nøgler for kontrollen. Slet den.`
        : `${file} må ikke gemmes i Git. Tag den ud med: git rm --cached "${file}"`,
    )
}

/** In a linked worktree the tools are in the main folder, as Git does not copy them. */
async function findToolsFolder() {
  const own = join(projectRoot, '.tools')
  if (isInstalled('gitleaks', { target: own })) return own
  const common = await git('rev-parse', '--path-format=absolute', '--git-common-dir')
  return join(dirname(common.trim()), '.tools')
}

const CHUNK = 500

/** Copies of the files as they are staged, which may differ from the working copy. */
async function secretProblems() {
  // Deleted files have nothing left to look at.
  const staged = names(await git('diff', '--cached', '--name-only', '-z', '--no-renames', '--diff-filter=d'))
  if (staged.length === 0) return []
  return withTemporaryFolder(async (folder) => {
    // The name "files" matters: .gitleaks.toml knows the web key's file by it.
    const copies = join(folder, 'files')
    await mkdir(copies)
    for (let start = 0; start < staged.length; start += CHUNK) {
      await git('checkout-index', `--prefix=${copies}${sep}`, '--', ...staged.slice(start, start + CHUNK))
    }
    const options = { project: projectRoot, toolsFolder: await findToolsFolder() }
    const found = await searchForSecrets('dir', copies, folder, options)
    const broken = found.find((finding) => finding.broken)
    if (broken) throw new Error(broken.message)
    return found.map(({ file, line, message }) => {
      const place = [file.replace(`${copies}${sep}`, ''), line].filter(Boolean).join(':')
      return `${place}: ${message}`
    })
  })
}

async function commitProblems() {
  const simple = [...(await branchProblems()), ...(await privateFileProblems())]
  if (simple.length > 0) return simple
  const secrets = await secretProblems()
  return secrets.length === 0 ? [] : [...secrets, 'Ret filen, kør git add på den, og gem igen.']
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

const HOOKS = { commit: commitProblems, push: pushProblems }

try {
  const problems = await HOOKS[process.argv[2]]()
  if (problems.length > 0) {
    console.error(`Afvist:\n${problems.join('\n')}`)
    process.exitCode = 1
  }
} catch (error) {
  console.error(
    'Afvist: Kunne ikke kontrollere det, så intet er gemt eller sendt. Kør: npm run setup, og prøv igen.\n' +
      `Teknisk detalje: ${error.message}`,
  )
  process.exitCode = 1
}
