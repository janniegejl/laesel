// Starts the app with the local practice login and database: npm run dev
// Messages are in Danish. scripts/lib/keeper.mjs does the work and cleans up.
import {
  Stop,
  WEB_PORT,
  clearEarlierRun,
  getSet,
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

let isTold = false

/** A second start takes over from the first. Its keeper is asked directly, and it saves the data first. */
function takeOver(keepers) {
  if (!isTold) console.log('Læsel kører allerede. Den gemmer og stopper, og så startes den igen.')
  isTold = true
  keepers.forEach(({ pid }) => sendSignal(pid, 'SIGTERM'))
}

async function start() {
  const set = getSet('dev')
  requireTools()
  if (!(await clearEarlierRun(set, { isStopped: () => stopping, onKeepers: takeOver }))) return 0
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
