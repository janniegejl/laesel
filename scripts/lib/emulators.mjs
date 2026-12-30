// The two sets of emulators: "dev" for the open app and "test" for the checks. They share nothing.
// dev.mjs and with-emulators.mjs start them through keeper.mjs, which always cleans up.
import { fork } from 'node:child_process'
import { once } from 'node:events'
import { readFileSync, statSync } from 'node:fs'
import { connect } from 'node:net'
import { join } from 'node:path'
import { describeUserOf, listProcesses, sendSignal, stopGroup, waitUntil } from './processes.mjs'
import { isInstalled, projectRoot } from './tools.mjs'

export const PROJECT = 'demo-laesel'
export const WEB_PORT = 5173

const KEEPER = join(projectRoot, 'scripts', 'lib', 'keeper.mjs')
const FIREBASE = join(projectRoot, 'node_modules', 'firebase-tools')
const FIREBASE_PROGRAM = join(FIREBASE, 'lib', 'bin', 'firebase.js')
export const VITE_PROGRAM = join(projectRoot, 'node_modules', 'vite', 'bin', 'vite.js')
const EMULATOR_FOLDER = join(projectRoot, '.tools', 'firebase-emulators')

/** A problem with an explanation for the user. */
export class Stop extends Error {}

/** The ports in a firebase.json by name. The websocket belongs to Firestore. */
export function portsOf(configFile) {
  const { emulators } = JSON.parse(readFileSync(configFile, 'utf8'))
  const named = Object.entries(emulators).filter(([, { port }]) => port)
  return {
    ...Object.fromEntries(named.map(([name, { port }]) => [name, port])),
    websocket: emulators.firestore.websocketPort,
  }
}

export function getSet(name) {
  const isDev = name === 'dev'
  const config = join(projectRoot, isDev ? 'firebase.json' : 'firebase.test.json')
  const data = isDev && join(projectRoot, '.emulator-data')
  // For logs and temporary files. An export passes through it, so for the app it is not in a cache.
  const folder = data ? join(data, 'work') : join(projectRoot, '.cache', 'emulators', name)
  return { name, config, data, folder, ports: portsOf(config), web: isDev && WEB_PORT }
}

/** The Firestore emulator that the installed firebase-tools uses, so its version is pinned with it. */
function emulatorFile() {
  const list = join(FIREBASE, 'lib', 'emulator', 'downloadableEmulatorInfo.json')
  const { downloadPathRelativeToCacheDir: name, expectedSize } = JSON.parse(readFileSync(list, 'utf8')).firestore
  return { path: join(EMULATOR_FOLDER, name), expectedSize }
}

/** Looks at the size too, as a download that was interrupted leaves half a file. */
export function isEmulatorInstalled() {
  const { path, expectedSize } = emulatorFile()
  return statSync(path, { throwIfNoEntry: false })?.size === expectedSize
}

export function requireTools() {
  if (!isInstalled('java') || !isEmulatorInstalled()) {
    throw new Stop('Java eller databasens emulator mangler. Kør: npm run setup')
  }
}

// Settings on the machine that could point Firebase at another version, project or login.
const UNWANTED = /^(FIREBASE_|FIRESTORE_|GCLOUD_|GOOGLE_|CLOUDSDK_|XDG_|DEBUG$)/

/** How to start Firebase's own program. The environment is only for that and never for other programs. */
export function firebaseCommand(args, folder) {
  const kept = Object.entries(process.env).filter(([name]) => !UNWANTED.test(name))
  const env = {
    ...Object.fromEntries(kept),
    FIREBASE_EMULATORS_PATH: EMULATOR_FOLDER,
    // An empty settings folder: no login, and usage is only reported when the settings say yes.
    XDG_CONFIG_HOME: join(folder, 'settings'),
    // Firebase notes its running emulators here. Shared, the two sets would mistake each other.
    TMPDIR: join(folder, 'tmp'),
    NO_UPDATE_NOTIFIER: '1',
    // Without this Firebase looks for news on the internet and may refuse to start.
    CI: '1',
    NO_COLOR: '1',
  }
  return { args: [FIREBASE_PROGRAM, ...args], env }
}

/** What Firebase's own libraries read to find the emulators. */
export const addressesOf = ({ ports }) => ({
  GCLOUD_PROJECT: PROJECT,
  FIRESTORE_EMULATOR_HOST: `127.0.0.1:${ports.firestore}`,
  FIREBASE_AUTH_EMULATOR_HOST: `127.0.0.1:${ports.auth}`,
  FIREBASE_EMULATOR_HUB: `127.0.0.1:${ports.hub}`,
})

function answers(host, port) {
  return new Promise((done) => {
    const socket = connect({ host, port, timeout: 1000 })
    const finish = (result) => () => {
      socket.destroy()
      done(result)
    }
    socket.on('connect', finish(true))
    socket.on('error', finish(false))
    socket.on('timeout', finish(false))
  })
}

/** Also looks at ::1, since "localhost" can mean both. */
export async function isPortTaken(port) {
  return (await Promise.all(['127.0.0.1', '::1'].map((host) => answers(host, port)))).includes(true)
}

export async function requireFreePorts({ ports, web }) {
  for (const port of [web, ...Object.values(ports)].filter(Boolean)) {
    if (!(await isPortTaken(port))) continue
    const user = await describeUserOf(port)
    throw new Stop(`Port ${port} bruges af et andet program${user}. Luk det, og prøv igen.`)
  }
}

/** True for "node <file> ...", but not for a shell or an editor that only mentions the file. */
function isNodeRunning(command, file) {
  const before = command.slice(0, command.indexOf(`${file} `))
  return command.includes(`${file} `) && /(^|\/)node $/.test(before) && !before.includes(' -')
}

/** This set's own programs. Each is known by full paths in this project, which no stranger has. */
export async function ownProcesses({ name, config, ports }) {
  const isKeeper = ({ command }) => isNodeRunning(command, `${KEEPER} ${name}`)
  const isFirebase = ({ command }) => isNodeRunning(command, FIREBASE_PROGRAM) && command.includes(` ${config} `)
  const isDatabase = ({ command }) =>
    command.startsWith('java ') && command.includes(EMULATOR_FOLDER) && command.includes(`--port ${ports.firestore} `)
  const isVite = ({ command }) => name === 'dev' && isNodeRunning(command, `${VITE_PROGRAM} --port ${WEB_PORT}`)
  const all = await listProcesses()
  const helpers = all.filter((found) => isFirebase(found) || isDatabase(found) || isVite(found))
  return { keepers: all.filter(isKeeper), helpers }
}

/** Stops programs whose keeper is gone. Java outlives Firebase, so it can take a few rounds. */
export async function stopOrphans(set) {
  const isClean = await waitUntil(
    async () => {
      const { keepers, helpers } = await ownProcesses(set)
      const alive = new Set([...keepers, ...helpers].map(({ pid }) => pid))
      const orphans = helpers.filter(({ parent }) => !alive.has(parent))
      orphans.forEach(({ pid }) => sendSignal(pid, 'SIGKILL'))
      return orphans.length === 0
    },
    { timeout: 10_000, interval: 50 },
  )
  if (!isClean) throw new Stop('Emulatorerne fra en tidligere kørsel kunne ikke stoppes. Genstart computeren.')
}

/**
 * After a sudden stop the keeper is still saving and cleaning up. It is given time to finish.
 * `onKeepers` gets the keepers each time some are found, as a new one can start meanwhile.
 * False when `isStopped` ended the wait.
 */
export async function clearEarlierRun(set, { isStopped, onKeepers = () => {} }) {
  let keepers = []
  const isOver = await waitUntil(
    async () => {
      if (isStopped()) return true
      keepers = (await ownProcesses(set)).keepers
      if (keepers.length > 0) onKeepers(keepers)
      return keepers.length === 0
    },
    { timeout: 60_000 },
  )
  if (isStopped()) return false
  if (!isOver) {
    throw new Stop(`Emulatorerne er i brug af en anden kørsel (proces ${keepers[0].pid}). Prøv igen bagefter.`)
  }
  await stopOrphans(set)
  return true
}

/** Starts keeper.mjs, also with a command. `ended` gives the command's exit code, or 1 after a failure. */
export function startKeeper(set, only, command = []) {
  const keeper = fork(KEEPER, [set.name, only, ...command], {
    // Otherwise options given to this program would hide the keeper from ownProcesses.
    execArgv: [],
    // In a group of its own, so Ctrl+C or a sudden stop of this program does not reach it.
    detached: true,
    stdio: ['inherit', 'inherit', 'inherit', 'ipc'],
  })
  let group
  // The channel closes after the last message, so nothing it says is lost.
  const ended = Promise.all([once(keeper, 'exit'), once(keeper, 'disconnect')]).then(async ([[code]]) => {
    if (code !== null) return code
    console.error('Emulatorerne stoppede uventet. Det nyeste er ikke gemt.')
    if (group) await stopGroup(group)
    await stopOrphans(set)
    return 1
  })
  const ready = new Promise((done) => {
    keeper.on('message', ({ notice, group: started }) => {
      if (notice) console.error(notice)
      group ??= started
      if (started) done(true)
    })
    keeper.on('exit', () => done(false))
  })
  const stop = () => {
    if (keeper.connected) keeper.send('stop', () => {})
    return ended
  }
  return { ready, ended, stop }
}
