// Starts the app with the local practice login and database: npm run dev
// Messages are in Danish. scripts/lib/keeper.mjs does the work and cleans up.
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  Stop,
  WEB_PORT,
  clearEarlierRun,
  getSet,
  requireFreePorts,
  requireTools,
  startKeeper,
} from './lib/emulators.mjs'
import { listProcesses, sendSignal, waitUntil } from './lib/processes.mjs'
import { projectRoot } from './lib/tools.mjs'
import { TEST_USER } from './seed.mjs'

const PID_FILE = join(projectRoot, '.cache', 'dev.pid')

let keeper
let stopping = false
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(signal, () => {
    // npm can pass the same signal on, so it may come twice.
    if (stopping) return
    stopping = true
    console.log('Gemmer testdata og stopper ...')
    keeper?.stop()
  })
}

const readPidFile = () => readFile(PID_FILE, 'utf8').catch(() => '')

/** A number can have gone to another program since. The time it started tells them apart. */
async function findEarlierDev() {
  const [pid, started] = (await readPidFile()).split('\n')
  const all = pid ? await listProcesses() : []
  return all.find(
    (found) => found.pid === Number(pid) && found.started === started && found.command.includes('scripts/dev.mjs'),
  )
}

/** A second start takes over from the first, which saves its data and stops. */
async function replaceEarlierDev() {
  const earlier = await findEarlierDev()
  if (!earlier) return
  console.log('Læsel kører allerede. Den gemmer og stopper, og så startes den igen.')
  sendSignal(earlier.pid, 'SIGTERM')
  const isGone = async () => (await findEarlierDev()) === undefined
  // Its keeper still saves the data after a hard stop.
  if (!(await waitUntil(isGone, { timeout: 60_000 }))) sendSignal(earlier.pid, 'SIGKILL')
}

async function writePidFile() {
  const self = (await listProcesses()).find(({ pid }) => pid === process.pid)
  const content = `${process.pid}\n${self.started}\n`
  await mkdir(join(projectRoot, '.cache'), { recursive: true })
  await writeFile(PID_FILE, content)
  return content
}

async function start() {
  const set = getSet('dev')
  requireTools()
  await replaceEarlierDev()
  const mine = await writePidFile()
  try {
    await clearEarlierRun(set)
    await requireFreePorts(set)
    if (stopping) return true
    console.log('Læsel starter ...')
    keeper = startKeeper(set, 'auth,firestore')
    if (await keeper.ready) {
      console.log(`Klar: http://localhost:${WEB_PORT}`)
      console.log(`Øvelogin: ${TEST_USER.name} (${TEST_USER.email})`)
      console.log('Stop med Ctrl+C. Så bliver testdata gemt.')
    }
    return await keeper.ended
  } finally {
    // A newer start may have written its own number.
    if ((await readPidFile()) === mine) await rm(PID_FILE, { force: true })
  }
}

try {
  process.exitCode = (await start()) ? 0 : 1
} catch (error) {
  console.error(error instanceof Stop ? error.message : `Læsel kunne ikke starte.\n${error.stack}`)
  process.exitCode = 1
}
