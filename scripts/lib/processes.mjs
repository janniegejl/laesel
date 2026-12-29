// Looks up running programs, so that only this project's own are ever stopped.
import { setTimeout as sleep } from 'node:timers/promises'
import { runCommand } from './run-command.mjs'

// Dates must be written the same way every time, and æ, ø and å in a path must stay readable.
const LANGUAGE = { LC_ALL: '', LC_TIME: 'C', LC_CTYPE: process.platform === 'darwin' ? 'UTF-8' : 'C.UTF-8', TZ: 'UTC' }

/** Every program on the machine as { pid, parent, started, command }. */
export async function listProcesses() {
  const wanted = 'pid=,ppid=,lstart=,command='
  const result = await runCommand('ps', ['-axww', '-o', wanted], { env: LANGUAGE, timeout: 10_000 })
  if (!result.ok) throw new Error(`ps: ${result.problem ?? result.stderr}`)
  return result.stdout.split('\n').flatMap((line) => {
    const [columns = '', pid, parent, started] = /^ *(\d+) +(\d+) (.{24})/.exec(line) ?? []
    return pid
      ? [{ pid: Number(pid), parent: Number(parent), started, command: line.slice(columns.length).trim() }]
      : []
  })
}

/** Says which program uses a port, for example " (node, proces 123)". Empty when nobody can tell. */
export async function describeUserOf(port) {
  const { stdout } = await runCommand('lsof', ['-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-Fpc'], { timeout: 10_000 })
  const [, pid, name] = /^p(\d+)\nc(.+)$/m.exec(stdout) ?? []
  return pid ? ` (${name}, proces ${pid})` : ''
}

export function sendSignal(pid, signal) {
  try {
    process.kill(pid, signal)
  } catch (error) {
    // It ended by itself in the meantime.
    if (error.code !== 'ESRCH') throw error
  }
}

/** Asks until the answer is yes. False when that takes too long. */
export async function waitUntil(isTrue, { timeout, interval = 100 }) {
  const deadline = Date.now() + timeout
  while (!(await isTrue())) {
    if (Date.now() > deadline) return false
    await sleep(interval)
  }
  return true
}
