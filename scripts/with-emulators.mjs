// Runs a command while the emulators of the checks are open, and ends with its exit code.
// The keeper starts the command, so it is also stopped when this program is.
// node scripts/with-emulators.mjs --only=auth,firestore[,hosting] -- <command>
import { Stop, clearEarlierRun, getSet, requireFreePorts, requireTools, startKeeper } from './lib/emulators.mjs'

const EMULATORS = ['auth', 'firestore', 'hosting']

let keeper
let stopping = false

function stop() {
  stopping = true
  keeper?.stop()
}
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, stop)

function readArguments(args) {
  const separator = args.indexOf('--')
  const options = separator < 0 ? args : args.slice(0, separator)
  const command = separator < 0 ? [] : args.slice(separator + 1)
  const only = options.length === 1 && options[0].startsWith('--only=') ? options[0].slice('--only='.length) : ''
  if (!only.split(',').every((name) => EMULATORS.includes(name))) {
    throw new Stop(`Skriv --only= først. Vælg mellem ${EMULATORS.join(', ')}.`)
  }
  if (command.length === 0) throw new Stop('Skriv kommandoen efter --')
  return { only, command }
}

async function start() {
  const { only, command } = readArguments(process.argv.slice(2))
  const set = getSet('test')
  requireTools()
  if (!(await clearEarlierRun(set, { isStopped: () => stopping }))) return 1
  await requireFreePorts(set)
  if (stopping) return 1
  keeper = startKeeper(set, only, command)
  const code = await keeper.ended
  return stopping ? 1 : code
}

try {
  process.exitCode = await start()
} catch (error) {
  console.error(error instanceof Stop ? error.message : `Emulatorerne kunne ikke bruges.\n${error.stack}`)
  process.exitCode = 1
}
