// Looks up running programs, so that only this project's own are ever stopped.
import { setTimeout as sleep } from 'node:timers/promises'
import { runCommand } from './run-command.mjs'

// So that æ, ø and å in a path stay readable.
const LANGUAGE = { LC_ALL: '', LC_CTYPE: process.platform === 'darwin' ? 'UTF-8' : 'C.UTF-8' }

/** Every program on the machine as { pid, parent, command }. */
export async function listProcesses() {
  const result = await runCommand('ps', ['-axww', '-o', 'pid=,ppid=,command='], { env: LANGUAGE, timeout: 10_000 })
  if (!result.ok) throw new Error(`ps: ${result.problem ?? result.stderr}`)
  return result.stdout.split('\n').flatMap((line) => {
    const [, pid, parent, command] = /^ *(\d+) +(\d+) (.*)/.exec(line) ?? []
    return pid ? [{ pid: Number(pid), parent: Number(parent), command: command.trim() }] : []
  })
}

/** Says which program uses a port, for example " (node, proces 123)". Empty when nobody can tell. */
export async function describeUserOf(port) {
  const { stdout } = await runCommand('lsof', ['-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-Fpc'], { timeout: 10_000 })
  const [, pid, name] = /^p(\d+)\nc(.+)$/m.exec(stdout) ?? []
  return pid ? ` (${name}, proces ${pid})` : ''
}

/** False when it has ended by itself in the meantime. */
export function sendSignal(pid, signal) {
  try {
    return process.kill(pid, signal)
  } catch (error) {
    // macOS answers EPERM for a group where everything has ended but is not cleared away yet.
    if (error.code === 'ESRCH' || (error.code === 'EPERM' && pid < 0)) return false
    throw error
  }
}

/** Stops a program that was started with `detached`, and everything it has started itself. */
export async function stopGroup(pid) {
  sendSignal(-pid, 'SIGTERM')
  await waitUntil(() => !sendSignal(-pid, 0), { timeout: 3000, interval: 20 })
  sendSignal(-pid, 'SIGKILL')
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
