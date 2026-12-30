// Starts the app with the local practice login and database: npm run dev
// Messages are in Danish. scripts/lib/keeper.mjs does the work and cleans up.
import {
  Stop,
  WEB_PORT,
  clearEarlierRun,
  getSet,
  ownProcesses,
  requireFreePorts,
  requireTools,
  startKeeper,
} from './lib/emulators.mjs'
import { sendSignal } from './lib/processes.mjs'
import { TEST_USER } from './seed.mjs'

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

/** A second start takes over from the first. Its keeper is asked directly, and it saves the data first. */
async function replaceEarlierDev(set) {
  const { keepers } = await ownProcesses(set)
  if (keepers.length > 0) console.log('Læsel kører allerede. Den gemmer og stopper, og så startes den igen.')
  keepers.forEach(({ pid }) => sendSignal(pid, 'SIGTERM'))
  await clearEarlierRun(set)
}

async function start() {
  const set = getSet('dev')
  requireTools()
  await replaceEarlierDev(set)
  await requireFreePorts(set)
  if (stopping) return 0
  console.log('Læsel starter ...')
  keeper = startKeeper(set, 'auth,firestore')
  if (await keeper.ready) {
    console.log(`Klar: http://localhost:${WEB_PORT}`)
    console.log(`Øvelogin: ${TEST_USER.name} (${TEST_USER.email})`)
    console.log('Stop med Ctrl+C. Så bliver testdata gemt.')
  }
  const code = await keeper.ended
  if (code === 0 && !stopping) console.log('Læsel er stoppet her, fordi den er startet et andet sted.')
  return code
}

try {
  process.exitCode = await start()
} catch (error) {
  console.error(error instanceof Stop ? error.message : `Læsel kunne ikke starte.\n${error.stack}`)
  process.exitCode = 1
}
