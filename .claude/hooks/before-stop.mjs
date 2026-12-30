// When Claude is about to stop: runs the quick check if the code has changed since it was last looked at.
// Red stops Claude once. The same code is never checked twice, and a conversation without changes in the
// code costs nothing. If the check cannot run or takes too long, Claude stops, and the user is told.
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { lstat, mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { byCode, git, readContent } from '../../scripts/lib/files.mjs'
import { readProof } from '../../scripts/lib/fingerprint.mjs'
import { projectRoot } from '../../scripts/lib/tools.mjs'
import { runHook } from './lib/input.mjs'

const SECONDS = 20
const MAX_SHOWN = 10
const CODE =
  /^(src|tests|scripts|eslint)\/|^(index\.html|package\.json|firestore\.rules|tsconfig[\w.]*\.json|[\w.]+\.config\.[jt]s)$/
/** Free of rules, so nothing in them can make the check red. */
const SKETCHES = 'src/sketches/'
const LAST_LOOK = join(projectRoot, '.cache', 'before-stop.json')

const tryGit = (...args) => git(projectRoot, ...args).catch(() => '')

/** The code that is not as it was when the work left main. Saving it as a commit makes no difference. */
async function changedCode() {
  let base = ''
  for (const main of ['main', 'origin/main']) base ||= (await tryGit('merge-base', main, 'HEAD')).trim()
  const [changed, added] = await Promise.all([
    tryGit('diff', '--name-only', '--no-renames', '-z', base || 'HEAD'),
    tryGit('ls-files', '-z', '--others', '--exclude-standard'),
  ])
  const files = [...new Set(`${changed}${added}`.split('\0'))]
    .filter((file) => CODE.test(file) && !file.startsWith(SKETCHES))
    .toSorted(byCode)
  return { base, files }
}

async function hashOf({ base, files }) {
  const hash = createHash('sha256').update(base)
  for (const file of files) {
    const content = await readContent(projectRoot, file).catch(() => 'deleted')
    hash.update(`\0${file}\0${content.length}\0`).update(content)
  }
  return hash.digest('hex')
}

/** Claude has run a check itself, it was green, and no file is newer. */
async function isProven(files) {
  const proofs = await Promise.all([readProof('check-quick'), readProof('check-full')])
  const finished = Math.max(...proofs.map((proof) => Date.parse(proof?.finishedAt ?? '') || 0))
  const times = files.map((file) => lstat(join(projectRoot, file)).then(({ mtimeMs }) => mtimeMs))
  return (await Promise.all(times).catch(() => [Infinity])).every((time) => time < finished)
}

/** The report from the quick check, or undefined if it was not finished. */
function runQuickCheck() {
  return new Promise((done) => {
    const args = [join('scripts', 'check.mjs'), '--quick', '--json']
    const child = spawn(process.execPath, args, { cwd: projectRoot, stdio: ['ignore', 'pipe', 'ignore'] })
    // SIGTERM lets the check stop the programs it has started itself.
    const stop = () => {
      child.kill('SIGTERM')
      setTimeout(() => child.kill('SIGKILL'), 2000).unref()
    }
    const timer = setTimeout(stop, SECONDS * 1000)
    for (const signal of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.once(signal, stop)
    let output = ''
    child.stdout.setEncoding('utf8').on('data', (chunk) => (output += chunk))
    child.on('error', () => done(undefined))
    child.on('close', () => {
      clearTimeout(timer)
      try {
        done(JSON.parse(output))
      } catch {
        done(undefined)
      }
    })
  })
}

function explainRed({ steps }) {
  const findings = steps.flatMap((step) => step.findings.map((finding) => ({ ...finding, step: step.name })))
  const lines = findings.slice(0, MAX_SHOWN).map(({ step, file, line, message }) => {
    const place = [file, line].filter(Boolean).join(':')
    return `- [${step}] ${[place, message.slice(0, 600)].filter(Boolean).join(' ')}`
  })
  if (findings.length > MAX_SHOWN) lines.push(`- ... and ${findings.length - MAX_SHOWN} more`)
  return [
    'The quick check (npm run check:quick) is red after the latest changes:',
    ...lines,
    'Fix the cause. It is technique, so the user does not have to hear about it. If it belongs to a sketch that',
    'will be thrown away, or it cannot be fixed now, stop and say in Danish what does not work yet.',
    'This is said once for the same code.',
  ].join('\n')
}

async function checkBeforeStop({ stop_hook_active: isSecondTime, background_tasks: tasks = [] }) {
  if (isSecondTime) return undefined
  // Claude is waiting for a check that it has started itself.
  if (tasks.some(({ command }) => /\bcheck\b/.test(command ?? ''))) return undefined
  const code = await changedCode()
  if (code.files.length === 0) return undefined

  const state = await hashOf(code)
  const last = await readFile(LAST_LOOK, 'utf8').catch(() => '')
  if (last === state) return undefined
  // Before the check, so that one that is interrupted does not run again and again.
  await mkdir(join(projectRoot, '.cache'), { recursive: true })
  await writeFile(LAST_LOOK, state)
  if (await isProven(code.files)) return undefined

  const report = existsSync(join(projectRoot, 'node_modules')) ? await runQuickCheck() : undefined
  if (!report) {
    return {
      systemMessage:
        `Den hurtige kontrol blev ikke færdig (den har højst ${SECONDS} sekunder), så det seneste er ikke ` +
        'kontrolleret endnu. Du behøver ikke gøre noget: det bliver kontrolleret, før det kan komme på main.',
    }
  }
  return report.ok ? undefined : { decision: 'block', reason: explainRed(report) }
}

await runHook('before-stop', checkBeforeStop)
