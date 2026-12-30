// Owns the emulators and what runs with them: Vite or a command. Started by startKeeper in emulators.mjs.
// It runs in the background and stops everything when it is asked to, and also when the program
// that started it disappears. So nothing is left behind, and the test data is saved in both cases.
import { spawn } from 'node:child_process'
import { appendFileSync, existsSync, openSync, readFileSync, readdirSync } from 'node:fs'
import { mkdir, rename, rm } from 'node:fs/promises'
import { delimiter, dirname, join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { seed } from '../seed.mjs'
import { clearNext, openData, promoteData } from './emulator-data.mjs'
import {
  PROJECT,
  VITE_PROGRAM,
  addressesOf,
  firebaseCommand,
  getSet,
  isPortTaken,
  ownProcesses,
  stopOrphans,
} from './emulators.mjs'
import { stopGroup, waitUntil } from './processes.mjs'
import { projectRoot, toolPath } from './tools.mjs'

const [name, only, ...command] = process.argv.slice(2)
const set = getSet(name)
const log = join(set.folder, 'emulators.log')
// After a failure the folder gets this name, so the next start does not remove the explanation.
const failedFolder = `${set.folder}-failed`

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

/** A problem that the logs say more about. The user is told once where they are, after all problems. */
class LoggedProblem extends Error {}

/** Starts a program in a group of its own. `ended` never fails, also when the program could not start. */
function launch(file, args, options) {
  const child = spawn(file, args, { detached: true, ...options })
  const program = { child, hasEnded: false }
  const end = (result) => Object.assign(program, result, { hasEnded: true })
  program.ended = new Promise((done) => {
    // Without a code it was stopped by a signal.
    child.once('exit', (code) => done(end({ code: code ?? 1 })))
    child.once('error', (error) => done(end({ error })))
  })
  return program
}

async function waitForStart(program, isReady, createProblem) {
  const isStarted = await waitUntil(async () => stopping || program.hasEnded || (await isReady()), { timeout: 60_000 })
  if (!stopping && (!isStarted || program.hasEnded)) throw createProblem()
}

let isAlone = false
let firebase
// Vite or the command.
let app
// Only then may the content of the emulators replace the saved data.
let isDataLoaded = false

async function startEmulators() {
  const { keepers, helpers } = await ownProcesses(set)
  // Of two that start at the same moment the first, with the lowest number, goes on. Numbers start over
  // now and then, so one that has its emulators running already is never disturbed.
  const isFirst = ({ pid }) => pid < process.pid || helpers.some(({ parent }) => parent === pid)
  const other = keepers.find((keeper) => keeper.pid !== process.pid && isFirst(keeper))
  if (other) throw new Error(`Emulatorerne er i brug af en anden kørsel (proces ${other.pid}). Prøv igen bagefter.`)
  if (stopping) return
  isAlone = true
  await rm(set.folder, { recursive: true, force: true })
  await mkdir(join(set.folder, 'tmp'), { recursive: true })
  const saved = set.data && (await openData(set.data, (notice) => tell({ notice })))
  if (stopping) return
  const start = ['emulators:start', '--project', PROJECT, '--config', set.config, '--only', only]
  const { args, env } = firebaseCommand([...start, ...(saved ? ['--import', saved] : [])], set.folder)
  // The project's own Java, whatever else is on the machine.
  env.PATH = `${dirname(toolPath('java'))}${delimiter}${process.env.PATH}`
  const output = openSync(log, 'a')
  firebase = launch(process.execPath, args, { cwd: set.folder, env, stdio: ['ignore', output, output] })
  // The ports answer before saved logins are read, so this line is the only safe sign.
  const isReady = () => readFileSync(log, 'utf8').includes('All emulators ready!')
  await waitForStart(firebase, isReady, () => new LoggedProblem('Emulatorerne kunne ikke starte.'))
  if (stopping) return
  if (set.data && !saved) await seed(set.ports.auth)
  isDataLoaded = true
}

async function startVite() {
  const args = [VITE_PROGRAM, '--port', String(set.web), '--strictPort', '--host', '127.0.0.1', '--logLevel', 'warn']
  app = launch(process.execPath, args, { cwd: projectRoot, stdio: ['ignore', 'inherit', 'inherit'] })
  const isReady = () => isPortTaken(set.web)
  await waitForStart(app, isReady, () => new Error('Appen kunne ikke starte. Se fejlen ovenfor.'))
}

/** Java can end alone without Firebase stopping. Three times in a row, as a busy machine can be slow once. */
async function waitForDatabaseEnd() {
  let missed = 0
  while (missed < 3) {
    await sleep(1000)
    missed = (await isPortTaken(set.ports.firestore)) ? 0 : missed + 1
  }
}

async function run() {
  await startEmulators()
  if (stopping) return
  const [file, ...args] = command
  if (set.web) await startVite()
  else app = launch(file, args, { stdio: 'inherit', env: { ...process.env, ...addressesOf(set) } })
  if (stopping) return
  await tell({ group: app.child.pid })
  const problem = await Promise.race([
    stopAsked,
    app.ended.then(() => set.web && 'Appen stoppede uventet.'),
    firebase.ended.then(() => 'Emulatorerne stoppede uventet.'),
    ...(only.includes('firestore') ? [waitForDatabaseEnd().then(() => 'Databasen stoppede uventet.')] : []),
  ])
  if (app.error) throw new Error(`Kommandoen ${file} kunne ikke køre: ${app.error.message}`)
  if (problem && !stopping) throw new LoggedProblem(problem)
}

async function save() {
  const path = await clearNext(set.data)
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

async function saveOrExplain() {
  try {
    await save()
  } catch (error) {
    if (existsSync(set.folder)) appendFileSync(log, `\n${error.stack}\n`)
    throw new LoggedProblem('Testdata blev ikke gemt. Det, der var gemt før, er der stadig.')
  }
}

/** Every step runs, also when one before it failed. */
const problems = []
async function attempt(step) {
  try {
    await step()
  } catch (error) {
    problems.push(error)
  }
}

await attempt(() => Promise.race([run(), stopAsked]))
stopping = true
if (app?.child.pid) await attempt(() => stopGroup(app.child.pid))
if (set.data && isDataLoaded) await attempt(saveOrExplain)
// Everything worth keeping is saved, and Firebase has no other state, so it is stopped at once.
if (firebase) {
  firebase.child.kill('SIGKILL')
  await firebase.ended
}
await attempt(() => stopOrphans(set))
const notices = problems.map(({ message }) => message)
if (problems.length > 0 && isAlone && existsSync(set.folder)) {
  await rm(failedFolder, { recursive: true, force: true })
  await rename(set.folder, failedFolder)
  const logs = readdirSync(failedFolder).filter((file) => file.endsWith('.log'))
  const isLogged = problems.some((problem) => problem instanceof LoggedProblem)
  if (isLogged) notices.push(['Vis Claude:', ...logs].join(`\n  ${failedFolder}/`))
}
for (const notice of notices) await tell({ notice })
// How Vite ended says nothing about the data.
const code = set.web ? 0 : (app?.code ?? 1)
process.exit(problems.length > 0 ? 1 : code)
