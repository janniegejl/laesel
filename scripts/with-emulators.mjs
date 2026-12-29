// Runs a command while the emulators of the checks are open, and ends with its exit code.
// node scripts/with-emulators.mjs --only=auth,firestore[,hosting] -- <command>
import { spawn } from 'node:child_process'
import {
  Stop,
  addressesOf,
  clearEarlierRun,
  getSet,
  requireFreePorts,
  requireTools,
  startKeeper,
} from './lib/emulators.mjs'

const EMULATORS = ['auth', 'firestore', 'hosting']

let keeper
let child
let stopping = false

function stop() {
  stopping = true
  child?.kill('SIGTERM')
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

function runWith(set, [file, ...args]) {
  return new Promise((done, fail) => {
    child = spawn(file, args, { stdio: 'inherit', env: { ...process.env, ...addressesOf(set) } })
    child.on('error', (error) => fail(new Stop(`Kommandoen ${file} kunne ikke køre: ${error.message}`)))
    // Without a code it was stopped by a signal.
    child.on('exit', (code) => done(code ?? 1))
    // Without the emulators the rest of the command proves nothing.
    keeper.ended.then(() => child.kill('SIGTERM'))
  })
}

async function start() {
  const { only, command } = readArguments(process.argv.slice(2))
  const set = getSet('test')
  requireTools()
  await clearEarlierRun(set)
  await requireFreePorts(set)
  if (stopping) return 1
  keeper = startKeeper(set, only)
  try {
    if (!(await keeper.ready) || stopping) return 1
    return await runWith(set, command)
  } finally {
    await keeper.stop()
  }
}

try {
  const code = await start()
  const isClean = !stopping && (keeper === undefined || (await keeper.ended))
  process.exitCode = code === 0 && !isClean ? 1 : code
} catch (error) {
  console.error(error instanceof Stop ? error.message : `Emulatorerne kunne ikke bruges.\n${error.stack}`)
  process.exitCode = 1
}
