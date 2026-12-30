// One value that changes whenever something changes that could change the result of the checks, and the
// proofs in .cache/ of what was green with which value.
import { createHash } from 'node:crypto'
import { lstat, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { byCode, git, listAllFiles, listIgnoredFiles, readContent } from './files.mjs'
import { projectRoot, toolNames } from './tools.mjs'

const orMissing = (promise) => promise.catch(() => 'missing')

/** Ignored files that still take part: settings for the build, installed packages and tools. */
async function ignoredInputs(root) {
  const settings = (await readdir(root)).filter((name) => name.startsWith('.env')).toSorted(byCode)
  return [
    ...settings,
    join('node_modules', '.package-lock.json'),
    ...toolNames.map((name) => join('.tools', name, '.sha256')),
  ]
}

// The app, its own tests and documents. Everything else counts as the check program, also a kind of
// file nobody has thought of: then its tests run once too often, and never once too little.
const APP =
  /^(src|public|docs)\/|^tests\/(browser|components|data|design|emulator|logic|rules|security)\/|^[^/]*\.(md|html)$/

/** The guard of the browser tests, which tests/scripts/browser-guard.test.ts tries. */
const GUARD = 'tests/browser/fixtures.ts'

/** The files that the tests of the check program, in tests/scripts/, depend on. */
export const isCheckProgram = (file) => file === GUARD || !APP.test(file)

/** For the checks as a whole. The history is searched for secrets, and the quick check compares with main. */
export async function fingerprint(root = projectRoot) {
  const revision = (name) => orMissing(git(root, 'rev-parse', '--verify', '--quiet', name))
  const [commit, main] = await Promise.all([revision('HEAD'), revision('refs/heads/main')])
  return hashOf(root, () => true, { commit, main })
}

/** For the tests in tests/scripts/ alone. Many of them use Git, which is not the project's own. */
export const checkProgramFingerprint = async (root = projectRoot) =>
  hashOf(root, isCheckProgram, { git: await git(root, '--version') })

async function hashOf(root, isWanted, values) {
  const hash = createHash('sha256')
  // The length in front keeps two values from running together.
  const add = (name, value) => {
    const content = Buffer.from(value)
    hash.update(`${name}\0${content.length}\0`).update(content)
  }

  add('node', `${process.version} ${process.platform} ${process.arch}`)
  const names = Object.keys(process.env)
    .filter((name) => name.startsWith('VITE_'))
    .toSorted(byCode)
  add('settings', JSON.stringify(names.map((name) => [name, process.env[name]])))
  for (const [name, value] of Object.entries(values)) add(name, value)

  // A hidden file is an error in itself, so it has to count as well.
  const files = [...(await listAllFiles(root)), ...(await listIgnoredFiles(root))].filter(isWanted)
  const contents = await Promise.all(files.map((file) => readContent(root, file)))
  const modes = await Promise.all(files.map(async (file) => (await lstat(join(root, file))).mode & 0o111))
  files.forEach((file, index) => add(`file ${file} ${modes[index]}`, contents[index]))
  // Git skips a hook that is not executable, here or in what it has stored.
  add('hooks', await git(root, 'ls-files', '-s', '--', '.githooks'))

  const inputs = await ignoredInputs(root)
  const contentsOfInputs = await Promise.all(inputs.map((name) => orMissing(readFile(join(root, name)))))
  inputs.forEach((name, index) => add(`ignored ${name}`, contentsOfInputs[index]))
  return hash.digest('hex')
}

const proofFile = (name) => join(projectRoot, '.cache', `${name}.json`)

/** A proof that is missing or broken proves nothing. */
export const readProof = (name) =>
  readFile(proofFile(name), 'utf8')
    .then(JSON.parse)
    .catch(() => undefined)

/** Called before a run, so that one that is red or interrupted does not leave an old "green" behind. */
export const removeProof = (name) => rm(proofFile(name), { force: true })

export async function writeProof(name, proof) {
  await mkdir(join(projectRoot, '.cache'), { recursive: true })
  await writeFile(proofFile(name), `${JSON.stringify({ ...proof, finishedAt: new Date().toISOString() })}\n`)
}
