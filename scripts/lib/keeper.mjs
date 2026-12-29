// Owns the emulators, and for the open app also Vite. Started by startKeeper in emulators.mjs.
// It runs in the background and stops everything when it is asked to, and also when the program
// that started it disappears. So nothing is left behind, and the test data is saved in both cases.
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { openSync, readFileSync } from 'node:fs'
import { mkdir, rm } from 'node:fs/promises'
import { delimiter, dirname, join } from 'node:path'
import { seed } from '../seed.mjs'
import { clearNext, openData, promoteData } from './emulator-data.mjs'
import { PROJECT, firebaseCommand, getSet, isPortTaken, stopOrphans, VITE_PROGRAM } from './emulators.mjs'
import { waitUntil } from './processes.mjs'
import { projectRoot, toolPath } from './tools.mjs'

const [name, only] = process.argv.slice(2)
const set = getSet(name)
const log = join(set.folder, 'emulators.log')

let stopping = false
const stopAsked = new Promise((done) => {
  const stop = () => {
    stopping = true
    done()
  }
  process.on('message', stop)
  process.on('disconnect', stop)
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, stop)
  if (!process.connected) stop()
})

/** Tells the program that started this one, if it is still there. */
const tell = (message) =>
  new Promise((done) => {
    if (process.connected) process.send(message, () => done())
    else done()
  })

/** Starts a program. `ended` never fails, also when the program could not start. */
function launch(args, options) {
  const child = spawn(process.execPath, args, options)
  const program = { child, hasEnded: false }
  program.ended = once(child, 'exit')
    .catch(() => {})
    .then(() => {
      program.hasEnded = true
    })
  return program
}

async function waitForStart(program, isReady, problem) {
  const isStarted = await waitUntil(async () => stopping || program.hasEnded || (await isReady()), { timeout: 60_000 })
  if (!stopping && (!isStarted || program.hasEnded)) throw new Error(problem)
}

let firebase
let vite
// Only then may the content of the emulators replace the saved data.
let isDataLoaded = false

async function startEmulators() {
  await rm(set.folder, { recursive: true, force: true })
  await mkdir(join(set.folder, 'tmp'), { recursive: true })
  const saved = set.data && (await openData(set.data))
  if (stopping) return
  const start = ['emulators:start', '--project', PROJECT, '--config', set.config, '--only', only]
  const { args, env } = firebaseCommand([...start, ...(saved ? ['--import', saved] : [])], set.folder)
  // The project's own Java, whatever else is on the machine.
  env.PATH = `${dirname(toolPath('java'))}${delimiter}${process.env.PATH}`
  const output = openSync(log, 'a')
  firebase = launch(args, { cwd: set.folder, env, stdio: ['ignore', output, output] })
  // The ports answer before saved logins are read, so this line is the only safe sign.
  const isReady = () => readFileSync(log, 'utf8').includes('All emulators ready!')
  await waitForStart(firebase, isReady, `Emulatorerne kunne ikke starte. Se ${log}`)
  if (stopping) return
  if (set.data && !saved) await seed(set.ports.auth)
  isDataLoaded = true
}

async function startVite() {
  const args = [VITE_PROGRAM, '--port', String(set.web), '--strictPort', '--host', '127.0.0.1', '--logLevel', 'warn']
  vite = launch(args, { cwd: projectRoot, stdio: ['ignore', 'inherit', 'inherit'] })
  await waitForStart(vite, () => isPortTaken(set.web), 'Appen kunne ikke starte. Se fejlen ovenfor.')
}

async function run() {
  await startEmulators()
  if (stopping) return
  if (set.web) await startVite()
  if (stopping) return
  await tell({ ready: true })
  const programs = [firebase, vite].filter(Boolean)
  await Promise.race([stopAsked, ...programs.map((program) => program.ended)])
  if (!stopping) throw new Error(`Appen eller emulatorerne stoppede uventet. Se ${log}`)
}

async function save() {
  const path = await clearNext(set.data)
  await mkdir(set.data, { recursive: true })
  // Not Firebase's own export at exit: it removes the old copy first and hides errors.
  const answer = await fetch(`http://127.0.0.1:${set.ports.hub}/_admin/export`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path, initiatedBy: 'laesel' }),
    signal: AbortSignal.timeout(30_000),
  })
  if (!answer.ok) throw new Error(await answer.text())
  await promoteData(set.data)
}

async function stopVite() {
  vite.child.kill('SIGTERM')
  await waitUntil(() => vite.hasEnded, { timeout: 3000, interval: 20 })
  vite.child.kill('SIGKILL')
}

/** Every step runs, also when one before it failed. */
const problems = []
async function attempt(step, explain) {
  try {
    await step()
  } catch (error) {
    problems.push(explain(error))
  }
}

await attempt(
  () => Promise.race([run(), stopAsked]),
  (error) => error.message,
)
stopping = true
if (vite) await attempt(stopVite, (error) => error.message)
if (set.data && isDataLoaded) {
  await attempt(save, (error) => `Testdata blev ikke gemt. Den forrige kopi er bevaret. (${error.message})`)
}
// Everything worth keeping is saved, and Firebase has no other state, so it is stopped at once.
if (firebase) {
  firebase.child.kill('SIGKILL')
  await firebase.ended
}
await attempt(
  () => stopOrphans(set),
  (error) => error.message,
)
for (const problem of problems) await tell({ problem })
process.exit(problems.length === 0 ? 0 : 1)
