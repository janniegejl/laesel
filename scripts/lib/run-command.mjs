// Runs another program without a shell, so file names are never read as commands.
import { spawn } from 'node:child_process'

const MAX_OUTPUT = 64 * 1024 * 1024
const running = new Set()

// Variables that would make a program look at another repository or behave as in a test run.
// Git sets GIT_DIR and others when it calls a hook.
const UNWANTED = /^(GIT_|VITEST|GITLEAKS_|(NODE_ENV|MODE|DEV|PROD|TEST)$)/

function cleanEnvironment(extra) {
  const kept = Object.entries(process.env).filter(([name]) => !UNWANTED.test(name))
  return { ...Object.fromEntries(kept), NO_COLOR: '1', ...extra }
}

function killGroup(child) {
  try {
    // The minus sign means the program and everything it has started.
    process.kill(-child.pid, 'SIGKILL')
  } catch {
    child.kill('SIGKILL')
  }
}

export function killAll() {
  for (const child of running) killGroup(child)
}

/**
 * `input` is written to the program's standard input. With `binary` the output is left as bytes.
 * Never throws. `ok` is only true when the program ended by itself with exit code 0;
 * otherwise `problem` says in Danish why it did not finish, if that is what happened.
 */
export function runCommand(file, args, { cwd, env, input, binary = false, timeout = 180_000 } = {}) {
  return new Promise((done) => {
    const child = spawn(file, args, {
      cwd,
      env: cleanEnvironment(env),
      stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'],
      detached: true,
    })
    running.add(child)
    const output = { stdout: [], stderr: [] }
    let size = 0
    let problem

    const stop = (reason) => {
      problem ??= reason
      killGroup(child)
    }
    const timer = setTimeout(
      () => stop(`Stoppet efter ${Math.round(timeout / 1000)} sekunder uden at blive færdig.`),
      timeout,
    )
    const collect = (name) => (chunk) => {
      size += chunk.length
      if (size > MAX_OUTPUT) stop('Programmet skrev alt for meget og blev stoppet.')
      else output[name].push(chunk)
    }
    // A program that stops before it has read everything says why through its exit code.
    child.stdin?.on('error', () => {})
    child.stdin?.end(input)
    child.stdout.on('data', collect('stdout'))
    child.stderr.on('data', collect('stderr'))
    child.on('error', (error) => {
      problem ??=
        error.code === 'ENOENT' ? `Programmet findes ikke: ${file}` : `Programmet kunne ikke køre: ${error.message}`
      finish(null)
    })
    child.on('close', (code, signal) => {
      if (code === null) problem ??= `Programmet blev afbrudt (${signal}).`
      finish(code)
    })

    function finish(code) {
      clearTimeout(timer)
      running.delete(child)
      done({
        ok: code === 0 && problem === undefined,
        code,
        problem,
        stdout: binary ? Buffer.concat(output.stdout) : Buffer.concat(output.stdout).toString('utf8'),
        stderr: Buffer.concat(output.stderr).toString('utf8'),
      })
    }
  })
}
