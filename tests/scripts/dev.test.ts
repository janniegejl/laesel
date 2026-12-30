// Starts the real emulators, in throwaway copies of the project with free ports of their own.
// Neither an open dev server nor the emulators of the checks are touched.
import { execFileSync, fork, spawn, type ChildProcess } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:net'
import { dirname, join } from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { openData, promoteData } from '../../scripts/lib/emulator-data.mjs'
import { WEB_PORT, isPortTaken, portsOf } from '../../scripts/lib/emulators.mjs'
import { toolPath } from '../../scripts/lib/tools.mjs'
import { TEST_USER } from '../../scripts/seed.mjs'
import { createProject, link, removeProjects, repo, run, write } from './project'

const PATIENCE = 60_000
const read = (root: string, file: string) => readFileSync(join(root, file), 'utf8')
const readJson = (root: string, file: string) => JSON.parse(read(root, file)) as Record<string, unknown>

const waitFor = (isTrue: () => boolean) => vi.waitUntil(isTrue, { timeout: 40_000, interval: 50 })

const running: ChildProcess[] = []
const servers: Server[] = []

afterAll(() => {
  for (const child of running) child.kill('SIGKILL')
  for (const server of servers) server.close()
  removeProjects()
})

async function listen(port: number) {
  const server = createServer()
  await new Promise<void>((done, fail) => {
    server.on('error', fail)
    server.listen(port, '127.0.0.1', done)
  })
  return server
}

const PORTS_PER_RUN = 1000

/**
 * A block of ports for this run alone. It keeps the first one open, so another run takes another block.
 * All are below the ports the system hands out to any program, which could take one between two starts.
 */
async function claimPorts() {
  for (let first = 20_000; first < 32_000; first += PORTS_PER_RUN) {
    const server = await listen(first).catch(() => undefined)
    if (!server) continue
    servers.push(server)
    return first
  }
  throw new Error('every block of ports is in use')
}
const firstPort = await claimPorts()
let nextPort = firstPort + 1

async function findFreePorts(count: number) {
  const ports: number[] = []
  while (ports.length < count) {
    const port = nextPort++
    if (port >= firstPort + PORTS_PER_RUN) throw new Error('this run has used all its ports')
    if (!(await isPortTaken(port))) ports.push(port)
  }
  return ports
}

interface Ports {
  auth: number
  firestore: number
}

/** The project's own scripts and settings, but with other ports. */
async function createCopy() {
  const root = createProject({
    'index.html': '<!doctype html><title>Trial</title>',
    // Otherwise it would share its cache with the real dev server.
    'vite.config.mjs': "export default { cacheDir: '.cache/vite' }",
    'dist-e2e/index.html': '<!doctype html><title>Built</title>',
  })
  cpSync(join(repo, 'scripts'), join(root, 'scripts'), { recursive: true })
  cpSync(join(repo, 'firestore.rules'), join(root, 'firestore.rules'))
  link(root, 'node_modules')
  link(root, '.tools')
  const ports = await findFreePorts(20)
  const web = ports.pop() ?? 0
  for (const file of ['firebase.json', 'firebase.test.json']) {
    write(
      root,
      file,
      read(repo, file).replace(/("(?:port|websocketPort)": )\d+/g, (_, name: string) => `${name}${ports.pop()}`),
    )
  }
  const settings = 'scripts/lib/emulators.mjs'
  write(root, settings, read(root, settings).replace(`WEB_PORT = ${WEB_PORT}`, `WEB_PORT = ${web}`))
  const portsIn = (file: string) => portsOf(join(root, file)) as unknown as Ports
  return { root, web, dev: portsIn('firebase.json'), test: portsIn('firebase.test.json') }
}

type Copy = Awaited<ReturnType<typeof createCopy>>

/** Everything that still runs and was started from this copy. The temporary folder's name is unique. */
function leftovers({ root }: Copy) {
  const name = dirname(root).split('/').at(-1) ?? ''
  return execFileSync('ps', ['-axww', '-o', 'pid=,command='], { encoding: 'utf8' })
    .split('\n')
    .filter((line) => line.includes(name))
}

/** The file with this name that a message points at. */
function pathIn(output: string, name: string) {
  const line = output.split('\n').find((found) => found.endsWith(`/${name}`))
  if (!line) throw new Error(`${name} is not mentioned: ${output}`)
  return line.trim()
}

function killOwn(copy: Copy, name: string) {
  process.kill(Number.parseInt(leftovers(copy).find((line) => line.includes(name)) ?? '', 10), 'SIGKILL')
}

async function expectNothingLeft(copy: Copy) {
  await waitFor(() => leftovers(copy).length === 0)
  const ports = [copy.web, ...Object.values(copy.dev), ...Object.values(copy.test)] as number[]
  expect(await Promise.all(ports.map((port) => isPortTaken(port)))).toEqual(ports.map(() => false))
}

function start(root: string, args: string[]) {
  const child = spawn(process.execPath, args, { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] })
  running.push(child)
  let output = ''
  child.stdout.on('data', (chunk: Buffer) => (output += chunk.toString()))
  child.stderr.on('data', (chunk: Buffer) => (output += chunk.toString()))
  const ended = new Promise<number | null>((done) => {
    child.on('exit', done)
  })
  return { child, ended, output: () => output }
}

async function startDev({ root }: Copy) {
  const dev = start(root, ['scripts/dev.mjs'])
  await Promise.race([
    waitFor(() => dev.output().includes('Klar:')),
    dev.ended.then(() => {
      const log = join(root, '.emulator-data', 'work', 'emulators.log')
      throw new Error(`dev.mjs stopped: ${dev.output()}${existsSync(log) ? readFileSync(log, 'utf8') : ''}`)
    }),
  ])
  return dev
}

async function stopDev({ child, ended }: Awaited<ReturnType<typeof startDev>>) {
  child.kill('SIGTERM')
  return ended
}

const documentAt = (port: number) =>
  `http://127.0.0.1:${port}/v1/projects/demo-laesel/databases/(default)/documents/trial/book`
const asOwner = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }

const saveTitle = (port: number, title: string) =>
  fetch(documentAt(port), {
    method: 'PATCH',
    headers: asOwner,
    body: JSON.stringify({ fields: { title: { stringValue: title } } }),
  })

async function readTitle(port: number) {
  const answer = (await (await fetch(documentAt(port), { headers: asOwner })).json()) as {
    fields?: { title: { stringValue: string } }
  }
  return answer.fields?.title.stringValue
}

/** Signs in with the practice login and gives the name of the user. */
async function signIn(port: number) {
  const post = async (action: string, content: object) => {
    const address = `http://127.0.0.1:${port}/identitytoolkit.googleapis.com/v1/accounts:${action}?key=any`
    const headers = { 'Content-Type': 'application/json' }
    const answer = await fetch(address, { method: 'POST', headers, body: JSON.stringify(content) })
    return (await answer.json()) as unknown
  }
  const { email, password } = TEST_USER
  const { idToken } = (await post('signInWithPassword', { email, password, returnSecureToken: true })) as {
    idToken: string
  }
  const { users } = (await post('lookup', { idToken })) as { users: { displayName: string }[] }
  return users[0]?.displayName
}

describe('the settings', () => {
  const files = ['firebase.json', 'firebase.test.json']

  it('share no port, so the checks never touch the open database', () => {
    const [dev, test] = files.map((file) => portsOf(join(repo, file)) as Record<string, number>)
    expect(dev).toMatchObject({ auth: 9110, firestore: 8110 })
    expect(test).toMatchObject({ auth: 9210, firestore: 8210, hosting: 5210 })
    for (const ports of [dev, test]) {
      expect(Object.keys(ports ?? {})).toEqual(expect.arrayContaining(['websocket', 'hub', 'logging']))
    }
    const all = [WEB_PORT, ...Object.values(dev ?? {}), ...Object.values(test ?? {})]
    expect(new Set(all).size).toBe(all.length)
  })

  it.each(files)('%s is only reachable from this machine and has no extra page', (file) => {
    const { ui, singleProjectMode, ...emulators } = readJson(repo, file).emulators as Record<string, { host?: string }>
    expect(ui).toEqual({ enabled: false })
    expect(singleProjectMode).toBe(true)
    expect(Object.values(emulators).map(({ host }) => host)).toEqual(Object.values(emulators).map(() => '127.0.0.1'))
  })

  it('start the dev server for Claude at the same address', () => {
    const launch = JSON.parse(read(repo, '.claude/launch.json')) as { configurations: object[] }
    expect(launch.configurations).toEqual([
      { name: 'laesel', runtimeExecutable: 'npm', runtimeArgs: ['run', 'dev'], port: WEB_PORT },
    ])
    expect(readJson(repo, 'package.json').scripts).toMatchObject({ dev: 'node scripts/dev.mjs' })
  })
})

describe('the saved test data', () => {
  function createData(copies: Record<string, 'complete' | 'broken'>) {
    const folder = join(createProject(), '.emulator-data')
    for (const [name, state] of Object.entries(copies)) {
      const copy = join(folder, name)
      mkdirSync(join(copy, 'auth_export'), { recursive: true })
      writeFileSync(join(copy, 'name.txt'), name)
      writeFileSync(join(copy, 'auth_export', 'accounts.json'), state === 'complete' ? '{ "users": [] }' : '{ "us')
      const metadata = { firestore: { metadata_file: 'name.txt' }, auth: { path: 'auth_export' } }
      writeFileSync(join(copy, 'firebase-export-metadata.json'), JSON.stringify(metadata))
    }
    return folder
  }
  const current = (folder: string) => readFileSync(join(folder, 'current', 'name.txt'), 'utf8')

  it('is replaced by a complete copy, and the one before is kept', async () => {
    const folder = createData({ current: 'complete', previous: 'complete', next: 'complete' })
    await promoteData(folder)
    expect(current(folder)).toBe('next')
    expect(readFileSync(join(folder, 'previous', 'name.txt'), 'utf8')).toBe('current')
    expect(existsSync(join(folder, 'next'))).toBe(false)
  })

  it.each([['broken'], [undefined]] as const)('is kept when the new copy is %s', async (next) => {
    const folder = createData({ current: 'complete', ...(next && { next }) })
    await expect(promoteData(folder)).rejects.toThrow()
    expect(current(folder)).toBe('current')
  })

  it.each([
    ['nothing the first time', {}, undefined],
    ['the last saved copy', { current: 'complete', next: 'complete', previous: 'complete' }, 'current'],
    ['the new copy when the exchange was interrupted', { next: 'complete', previous: 'complete' }, 'next'],
    ['the previous copy when the new one is broken', { next: 'broken', previous: 'complete' }, 'previous'],
  ] as const)('opens %s', async (_, copies, expected) => {
    const folder = createData(copies)
    const opened = await openData(folder)
    expect(opened).toBe(expected && join(folder, 'current'))
    if (expected) expect(current(folder)).toBe(expected)
  })

  it('goes back to the previous copy when a file in the last one is damaged, and says so', async () => {
    const folder = createData({ next: 'complete', previous: 'complete' })
    writeFileSync(join(folder, 'next', 'books'), 'Emma, Persuasion')
    await promoteData(folder)
    cpSync(join(folder, 'current'), join(folder, 'previous'), { recursive: true })
    writeFileSync(join(folder, 'current', 'books'), 'Emma')
    const notices: string[] = []
    const opened = await openData(folder, (notice: string) => notices.push(notice))
    expect(opened).toBe(join(folder, 'current'))
    expect(readFileSync(join(folder, 'current', 'books'), 'utf8')).toBe('Emma, Persuasion')
    expect(readFileSync(join(folder, 'damaged', 'books'), 'utf8')).toBe('Emma')
    expect(notices.join()).toContain('beskadiget')
  })

  it('is not replaced by an empty database when it cannot be read', async () => {
    const folder = createData({ current: 'broken' })
    await expect(openData(folder)).rejects.toThrow('kan ikke læses')
    expect(current(folder)).toBe('current')
  })
})

describe.concurrent('with-emulators', () => {
  const program = 'scripts/with-emulators.mjs'

  it(
    'runs the command with the emulators, passes its exit code on and leaves nothing behind',
    async () => {
      const copy = await createCopy()
      write(
        copy.root,
        'try it.mjs',
        `const { FIRESTORE_EMULATOR_HOST: database, FIREBASE_AUTH_EMULATOR_HOST: auth, CI, XDG_CONFIG_HOME } = process.env
        const read = await fetch(\`http://\${database}/v1/projects/demo-laesel/databases/(default)/documents/books/a\`)
        const page = await fetch('http://127.0.0.1:${(copy.test as unknown as { hosting: number }).hosting}/')
        console.log(JSON.stringify({ read: read.status, auth: (await fetch(\`http://\${auth}/\`)).status, page: page.status, CI, XDG_CONFIG_HOME, args: process.argv.slice(2) }))
        process.exit(3)`,
      )
      const command = [process.execPath, 'try it.mjs', 'two words', '$(echo no)']
      const env = { CI: '', XDG_CONFIG_HOME: '/own' }
      const result = await run(copy.root, [program, '--only=auth,firestore,hosting', '--', ...command], env)
      expect([result.status, result.stderr]).toEqual([3, ''])
      expect(JSON.parse(result.stdout)).toEqual({
        read: 403,
        auth: 200,
        page: 200,
        ...env,
        args: ['two words', '$(echo no)'],
      })
      await expectNothingLeft(copy)
    },
    PATIENCE,
  )

  it.each([
    ['never ends', 'SIGKILL', '', (file: string) => [process.execPath, file]],
    ['runs behind a shell', 'SIGTERM', '', (file: string) => ['sh', '-c', `'${process.execPath}' '${file}'; true`]],
    ['ignores the signal', 'SIGTERM', "process.on('SIGTERM', () => {})", (file: string) => [process.execPath, file]],
  ] as const)(
    'stops a command that %s, and can start again at once',
    async (_, signal, extra, commandFor) => {
      const copy = await createCopy()
      const waiting = [program, '--only=auth', '--']
      write(copy.root, 'wait.mjs', `${extra}\nsetInterval(() => {}, 1000)\nconsole.log('started')`)
      const first = start(copy.root, [...waiting, ...commandFor(join(copy.root, 'wait.mjs'))])
      await waitFor(() => first.output().includes('started'))
      first.child.kill(signal)
      expect((await run(copy.root, [...waiting, process.execPath, '-e', ''])).status).toBe(0)
      await waitFor(() => first.child.exitCode !== null || first.child.signalCode !== null)
      expect(first.child.exitCode).toBe(signal === 'SIGKILL' ? null : 1)
      await expectNothingLeft(copy)
    },
    PATIENCE,
  )

  it('stops the command when the emulators and their keeper are gone', async () => {
    const copy = await createCopy()
    write(copy.root, 'wait.mjs', "setInterval(() => {}, 1000)\nconsole.log('started')")
    const { output, ended } = start(copy.root, [
      ...[program, '--only=auth', '--', 'sh', '-c'],
      `'${process.execPath}' '${join(copy.root, 'wait.mjs')}'; true`,
    ])
    await waitFor(() => output().includes('started'))
    killOwn(copy, 'keeper.mjs')
    expect(await ended).toBe(1)
    await expectNothingLeft(copy)
  })

  it('explains that a command does not exist', async () => {
    const copy = await createCopy()
    const { status, stderr } = await run(copy.root, [program, '--only=auth', '--', 'no-such-command'])
    expect([status, stderr]).toEqual([1, expect.stringContaining('Kommandoen no-such-command kunne ikke køre')])
  })

  it('keeps the logs of a failed start and says where they are', async () => {
    const copy = await createCopy()
    const java = dirname(toolPath('java', { target: join(copy.root, '.tools') }))
    rmSync(join(copy.root, '.tools'))
    mkdirSync(java, { recursive: true })
    for (const file of ['firebase-emulators', 'java/.sha256']) {
      symlinkSync(join(repo, '.tools', file), join(copy.root, '.tools', file))
    }
    const script =
      '#!/bin/sh\ncase "$*" in *-version*) echo \'openjdk version "25.0.1"\' >&2; exit;; esac\necho Failed to init the HTTP server\nexit 1\n'
    writeFileSync(join(java, 'java'), script, { mode: 0o755 })
    const { status, stderr } = await run(copy.root, [program, '--only=firestore', '--', 'node'])
    expect(status).toBe(1)
    const log = pathIn(stderr, 'firestore-debug.log')
    expect(readFileSync(log, 'utf8')).toContain('Failed to init the HTTP server')
    // Still there after the next start.
    expect((await run(copy.root, [program, '--only=auth', '--', process.execPath, '-e', ''])).status).toBe(0)
    expect(readFileSync(log, 'utf8')).toContain('Failed to init the HTTP server')
  })

  it.each([
    [['--only=auth'], 'Skriv kommandoen efter --'],
    [['--only=storage', '--', 'node'], 'Vælg mellem auth, firestore, hosting'],
    [['--', 'node'], 'Vælg mellem auth, firestore, hosting'],
  ])('explains a wrong use: %j', async (args, message) => {
    const { status, stderr } = await run(repo, [program, ...args])
    expect(status).toBe(1)
    expect(stderr).toContain(message)
  })

  it.each([
    ['Java', 'java'],
    ['the emulator', 'firebase-emulators'],
  ])('asks for setup when %s is missing', async (_, missing) => {
    const { root } = await createCopy()
    rmSync(join(root, '.tools'))
    if (missing !== 'java') {
      mkdirSync(join(root, '.tools'))
      cpSync(join(repo, '.tools', 'java'), join(root, '.tools', 'java'), { recursive: true })
    }
    for (const args of [['scripts/dev.mjs'], [program, '--only=firestore', '--', 'node']]) {
      const { status, stderr } = await run(root, args)
      expect(status).toBe(1)
      expect(stderr).toContain('Kør: npm run setup')
    }
  })
})

describe.concurrent('the dev server', () => {
  it(
    'keeps the data over a normal stop, also while the checks run',
    async () => {
      const copy = await createCopy()
      const first = await startDev(copy)
      expect(first.output()).toContain(`http://localhost:${copy.web}`)
      expect(first.output()).toContain('Anna')
      expect(first.output()).not.toContain(TEST_USER.password)
      expect((await fetch(`http://127.0.0.1:${copy.web}/`)).status).toBe(200)
      expect(await signIn(copy.dev.auth)).toBe('Anna')
      await saveTitle(copy.dev.firestore, 'Emma')
      const checks = [process.execPath, '-e', '']
      const command = ['scripts/with-emulators.mjs', '--only=auth,firestore', '--', ...checks]
      expect((await run(copy.root, command)).status).toBe(0)
      // Anyone may empty a cache, also while the app is open.
      rmSync(join(copy.root, '.cache'), { recursive: true })
      expect(await stopDev(first)).toBe(0)
      await expectNothingLeft(copy)

      const second = await startDev(copy)
      expect(await readTitle(copy.dev.firestore)).toBe('Emma')
      expect(await signIn(copy.dev.auth)).toBe('Anna')
      expect(await stopDev(second)).toBe(0)
    },
    PATIENCE,
  )

  it(
    'is replaced by a second start, and starts again after being killed',
    async () => {
      const copy = await createCopy()
      const first = await startDev(copy)
      await saveTitle(copy.dev.firestore, 'Emma')
      rmSync(join(copy.root, '.cache'), { recursive: true, force: true })
      const second = await startDev(copy)
      expect(await first.ended).toBe(0)
      expect(await readTitle(copy.dev.firestore)).toBe('Emma')
      await saveTitle(copy.dev.firestore, 'Persuasion')
      second.child.kill('SIGKILL')
      const third = await startDev(copy)
      expect(await readTitle(copy.dev.firestore)).toBe('Persuasion')

      // Without its keeper nothing is saved, but nothing is left running either.
      killOwn(copy, 'keeper.mjs')
      expect(await third.ended).toBe(1)
      expect(third.output()).toContain('stoppede uventet')
      await expectNothingLeft(copy)
    },
    PATIENCE,
  )

  it(
    'keeps the old data and says so when the new cannot be saved',
    async () => {
      const copy = await createCopy()
      await stopDev(await startDev(copy))
      const saved = join(copy.root, '.emulator-data', 'current', 'firebase-export-metadata.json')
      expect(existsSync(saved)).toBe(true)
      const dev = await startDev(copy)
      killOwn(copy, 'cloud-firestore-emulator')
      expect(await stopDev(dev)).toBe(1)
      expect(dev.output()).toContain('Testdata blev ikke gemt')
      expect(dev.output()).not.toMatch(/[{}]|message/)
      expect(readFileSync(pathIn(dev.output(), 'emulators.log'), 'utf8')).toContain('"message"')
      expect(existsSync(saved)).toBe(true)
      await expectNothingLeft(copy)
    },
    PATIENCE,
  )

  it(
    'stops and says so when the database ends by itself',
    async () => {
      const copy = await createCopy()
      const dev = await startDev(copy)
      killOwn(copy, 'cloud-firestore-emulator')
      await waitFor(() => dev.child.exitCode !== null)
      expect(dev.child.exitCode).toBe(1)
      expect(dev.output()).toContain('Databasen stoppede uventet')
      await expectNothingLeft(copy)
    },
    PATIENCE,
  )

  it(
    'is not disturbed by a second keeper',
    async () => {
      const copy = await createCopy()
      const dev = await startDev(copy)
      await saveTitle(copy.dev.firestore, 'Emma')
      const keeper = join(copy.root, 'scripts', 'lib', 'keeper.mjs')
      const second = fork(keeper, ['dev', 'auth,firestore'], { cwd: copy.root, silent: true })
      running.push(second)
      const messages: unknown[] = []
      second.on('message', (message) => messages.push(message))
      await waitFor(() => second.exitCode !== null)
      expect(messages).toEqual([{ notice: expect.stringContaining('i brug') as string }])
      expect(await stopDev(dev)).toBe(0)
      await stopDev(await startDev(copy))
      expect(dev.output()).not.toContain('ikke gemt')
    },
    PATIENCE,
  )

  it(
    'can be stopped while it starts',
    async () => {
      const copy = await createCopy()
      const dev = start(copy.root, ['scripts/dev.mjs'])
      await waitFor(() => leftovers(copy).some((line) => line.includes('firebase.js')))
      expect(await stopDev(dev)).toBe(0)
      expect(dev.output()).not.toContain('Klar:')
      await expectNothingLeft(copy)
    },
    PATIENCE,
  )

  it('leaves another program alone when it uses the port, and says which it is', async () => {
    const copy = await createCopy()
    servers.push(await listen(copy.dev.firestore))
    const { status, stderr } = await run(copy.root, ['scripts/dev.mjs'])
    expect(status).toBe(1)
    expect(stderr).toContain(`Port ${copy.dev.firestore} bruges af et andet program`)
    expect(stderr).toContain(`proces ${process.pid}`)
    expect(await isPortTaken(copy.dev.firestore)).toBe(true)
  })

  it('does not stop a program that only mentions its files', async () => {
    const copy = await createCopy()
    const firebase = join(copy.root, 'node_modules', 'firebase-tools', 'lib', 'bin', 'firebase.js')
    const emulator = join(copy.root, '.tools', 'firebase-emulators', 'emulator.jar')
    const texts = [
      ['scripts/dev.mjs'],
      [join(copy.root, 'scripts', 'lib', 'keeper.mjs'), 'dev', 'auth,firestore'],
      [firebase, 'emulators:start', '--config', join(copy.root, 'firebase.json'), '--only', 'auth'],
      [emulator, '--port', String(copy.dev.firestore), 'x'],
      [join(copy.root, 'node_modules', 'vite', 'bin', 'vite.js'), '--port', String(copy.web), 'x'],
    ]
    const strangers = texts.map((text) => start(copy.root, ['-e', 'setInterval(() => {}, 1000)', ...text]))
    servers.push(await listen(copy.dev.firestore))
    await run(copy.root, ['scripts/dev.mjs'])
    expect(strangers.map(({ child }) => child.exitCode ?? child.signalCode)).toEqual(texts.map(() => null))
  })
})
