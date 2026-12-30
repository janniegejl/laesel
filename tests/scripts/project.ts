// Throwaway projects for testing the checks. Nothing in the real project is touched.
import { execFile, execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const repo = fileURLToPath(new URL('../..', import.meta.url))
const violations = join(repo, 'tests', 'fixtures', 'violations')

const created: string[] = []

export function removeProjects() {
  for (const folder of created.splice(0)) rmSync(folder, { recursive: true, force: true })
}

export function write(root: string, file: string, content: string | Buffer) {
  const path = join(root, file)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, content)
}

// Git sets variables such as GIT_DIR when tests run from a hook. They would point at the real project.
const cleanEnvironment = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')))

export function git(root: string, ...args: string[]) {
  const identity = ['-c', 'user.name=Test', '-c', 'user.email=test@example.com']
  // Without this a machine that signs commits would ask its password manager for every one.
  const ownSettings = ['-c', 'core.hooksPath=/dev/null', '-c', 'commit.gpgSign=false']
  return execFileSync('git', [...identity, ...ownSettings, '-C', root, ...args], {
    encoding: 'utf8',
    env: cleanEnvironment,
  })
}

/** A new Git project with these files. The path has a space and a Danish letter, as real ones may. */
export function createProject(files: Record<string, string | Buffer> = {}) {
  const folder = realpathSync(mkdtempSync(join(tmpdir(), 'laesel-checks-')))
  created.push(folder)
  const root = join(folder, 'Læsel projekt')
  mkdirSync(root)
  git(root, 'init', '-q', '-b', 'main')
  for (const [file, content] of Object.entries(files)) write(root, file, content)
  return root
}

/** The files with violations from tests/fixtures/violations/<name>/bad. */
export function createFromFixture(name: string) {
  const root = createProject()
  cpSync(join(violations, name, 'bad'), root, { recursive: true })
  return root
}

const LETTERS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
const randomText = (length: number) =>
  Array.from({ length }, (_, index) => LETTERS[(index * 23 + 7) % LETTERS.length]).join('')

// Keys that look real. They are made here, so none is ever stored in the project.
export const webKey = () => `${['AI', 'za'].join('')}${randomText(35)}`
export const secretKey = () => `${['gh', 'p_'].join('')}${randomText(36)}`

export const firebaseConfig = () => `export const firebaseConfig = {
  apiKey: '${webKey()}',
  authDomain: 'demo-laesel.firebaseapp.com',
  projectId: 'demo-laesel',
  appId: '1:123456789012:web:0a1b2c3d4e5f6a7b8c9d0e',
}
`

/** A small app as it is usually written. No check may complain about any of it. */
export function createOrdinary() {
  const root = createProject()
  cpSync(join(violations, 'ordinary'), root, { recursive: true })
  write(root, 'src/data/firebaseConfig.ts', firebaseConfig())
  return root
}

export function link(root: string, name: string) {
  symlinkSync(join(repo, name), join(root, name))
}

const NOT_CREATED = [
  '.claude/agents',
  '.claude/rules',
  '.claude/skills',
  '.github/workflows',
  'src/logic',
  'tests/browser',
  'tests/emulator',
  'tests/rules',
  'tests/security',
]

/**
 * A project with the real check program in it. Add what the chosen steps look at.
 * It has its own list of folders that are not created yet, since the real list gets shorter over time.
 */
export function createCheckedProject(files: Record<string, string | Buffer> = {}, notCreated = NOT_CREATED) {
  const root = createProject({ '.gitignore': 'node_modules\n.tools\n.cache/\ndist/\n', ...files })
  cpSync(join(repo, 'scripts'), join(root, 'scripts'), { recursive: true })
  const listFile = join(root, 'scripts', 'lib', 'step-tools.mjs')
  const code = readFileSync(listFile, 'utf8')
  const list = /(?<=export const NOT_CREATED_YET = )\[[^\]]*\]/
  if (!list.test(code)) throw new Error('step-tools.mjs has no list NOT_CREATED_YET')
  writeFileSync(listFile, code.replace(list, JSON.stringify(notCreated)))
  for (const file of ['.gitleaks.toml', 'osv-scanner.toml']) cpSync(join(repo, file), join(root, file))
  link(root, 'node_modules')
  link(root, '.tools')
  return root
}

interface Step {
  name: string
  status: string
  findings: { file?: string; line?: number; message: string }[]
  notes: string[]
}

interface Report {
  ok: boolean
  mode: string
  steps: Step[]
}

export function run(root: string, args: string[], env: Record<string, string> = {}) {
  return new Promise<{ status: number | string; stdout: string; stderr: string }>((done) => {
    execFile(process.execPath, args, { cwd: root, env: { ...process.env, ...env } }, (error, stdout, stderr) => {
      done({ status: error ? (error.code ?? 'killed') : 0, stdout, stderr })
    })
  })
}

/** Runs the check program with only these steps. Running all of them here would never end. */
export async function runSteps(root: string, steps: string, env?: Record<string, string>) {
  const { status, stdout, stderr } = await run(root, ['scripts/check.mjs', `--only=${steps}`, '--json'], env)
  if (!stdout) throw new Error(stderr)
  const report = JSON.parse(stdout) as Report
  const step = report.steps.at(-1)
  if (!step) throw new Error('no step ran')
  return { status, report, step, messages: step.findings.map((found) => found.message).join('\n') }
}
