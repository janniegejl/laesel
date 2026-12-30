import { execFile, execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

// setup.mjs is run in a throwaway copy of the project, so nothing real is touched.
const repo = fileURLToPath(new URL('../..', import.meta.url))
const platform = `${process.platform}-${process.arch}`

let root: string
let project: string

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'laesel-setup-'))
  project = join(root, 'Læsel projekt')
  cpSync(join(repo, 'scripts'), join(project, 'scripts'), { recursive: true })
})

afterEach(() => rmSync(root, { recursive: true, force: true }))

function write(path: string, text: string) {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, text)
  return path
}

function useTool(url: string, content = '') {
  const sha256 = createHash('sha256').update(content).digest('hex')
  const platforms = { [platform]: { url, sha256, size: 1, bin: 'gitleaks' } }
  write(
    join(project, 'scripts', 'tools.json'),
    JSON.stringify({ gitleaks: { version: '1', source: 'test', platforms } }),
  )
}

function runSetup(args: string[], { env = {}, nodeArgs = [] as string[] } = {}) {
  return new Promise<{ status: number; stdout: string; stderr: string }>((done) => {
    execFile(
      process.execPath,
      [...nodeArgs, join(project, 'scripts', 'setup.mjs'), ...args],
      { env: { ...process.env, ...env } },
      (error, stdout, stderr) => done({ status: error ? Number(error.code) : 0, stdout, stderr }),
    )
  })
}

async function serveStatus(status: number) {
  const server = createServer((_, response) => response.writeHead(status).end())
  await new Promise<void>((done) => {
    server.listen(0, '127.0.0.1', done)
  })
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/tool`
  const close = () =>
    new Promise((done) => {
      server.close(done)
    })
  return { url, close }
}

describe('setup when getting a tool fails', () => {
  const offline = /Kunne ikke hente filen\. Tjek internetforbindelsen, og kør npm run setup igen\./

  it('explains a non-OK response in Danish', async () => {
    const server = await serveStatus(404)
    useTool(server.url)
    const run = await runSetup(['--yes', '--only=gitleaks'])
    await server.close()
    expect(run.status).toBe(1)
    expect(run.stderr).toMatch(offline)
    expect(run.stderr).toMatch(/Teknisk detalje: .*404/)
  })

  it('explains a refused connection in Danish', async () => {
    const server = await serveStatus(200)
    await server.close()
    useTool(server.url)
    const run = await runSetup(['--yes', '--only=gitleaks'])
    expect(run.status).toBe(1)
    expect(run.stderr).toMatch(offline)
    expect(run.stderr).toMatch(/Teknisk detalje: .*ECONNREFUSED/)
  })

  it('explains a wrong checksum in Danish', async () => {
    useTool(pathToFileURL(write(join(root, 'download'), 'tampered')).href, 'expected')
    const run = await runSetup(['--yes', '--only=gitleaks'])
    expect(run.status).toBe(1)
    expect(run.stderr).toContain('forkert kontrolsum')
  })

  it('explains a failed unpack in Danish', async () => {
    useTool(pathToFileURL(write(join(root, 'broken.tar.gz'), 'not an archive')).href, 'not an archive')
    const run = await runSetup(['--yes', '--only=gitleaks'])
    expect(run.status).toBe(1)
    expect(run.stderr).toMatch(/Kunne ikke pakke filen ud\. Kør npm run setup igen\.\nTeknisk detalje: /)
  })

  it('explains an unsupported computer in Danish', async () => {
    const preload = write(join(root, 'platform.mjs'), "Object.defineProperty(process, 'platform', { value: 'sunos' })")
    useTool('file:///unused')
    const run = await runSetup(['--yes', '--only=gitleaks'], { nodeArgs: ['--import', pathToFileURL(preload).href] })
    expect(run.status).toBe(1)
    expect(run.stderr).toContain(`Denne computer (sunos-${process.arch}) understøttes ikke.`)
    expect(run.stderr).not.toContain('    at ')
  })
})

const emulatorSize = 4

/** Stands in for the browser and for firebase-tools, which here "downloads" the emulator in no time. */
function useStandIns(emulator: string, download = 'data') {
  write(join(project, 'scripts', 'tools.json'), '{}')
  const browser = join(root, 'browser')
  write(join(browser, 'INSTALLATION_COMPLETE'), '')
  const location = JSON.stringify(`  Install location:    ${browser}`)
  write(join(project, 'node_modules', '@playwright', 'test', 'cli.js'), `console.log(${location})`)

  const firebase = join(project, 'node_modules', 'firebase-tools', 'lib')
  const details = { downloadPathRelativeToCacheDir: 'emulator.jar', expectedSize: emulatorSize }
  write(join(firebase, 'emulator', 'downloadableEmulatorInfo.json'), JSON.stringify({ firestore: details }))
  write(
    join(firebase, 'bin', 'firebase.js'),
    `if (process.argv[2] !== 'setup:emulators:firestore') process.exit(1)
    require('fs').writeFileSync(require('path').join(process.env.FIREBASE_EMULATORS_PATH, 'emulator.jar'), '${download}')`,
  )
  return write(join(project, '.tools', 'firebase-emulators', 'emulator.jar'), emulator)
}

// GitHub asks with the newest checks.yml, also for an old version that is put back.
it('goes past a tool it does not know only when an earlier release is put back', async () => {
  useTool(pathToFileURL(write(join(root, 'download'), 'a tool')).href, 'a tool')
  const args = ['--yes', '--only=gitleaks,newer']
  const { status, stdout } = await runSetup(args, { env: { ROLLBACK: 'true' } })
  expect([status, stdout]).toEqual([0, expect.stringContaining('newer')])
  expect(await runSetup(args)).toMatchObject({ status: 1, stderr: expect.stringContaining('Ukendt værktøj') as string })
})

it('setup with --only does not claim that more than the chosen tools is in place', async () => {
  useTool(pathToFileURL(write(join(root, 'download'), 'a tool')).href, 'a tool')
  const { status, stdout } = await runSetup(['--yes', '--only=gitleaks'])
  expect([status, stdout.trim().split('\n').at(-1)]).toEqual([0, 'De valgte værktøjer er på plads.'])
})

describe('setup of the database emulator', () => {
  it('says what it gets and how large it is, and gets the version of firebase-tools', async () => {
    const file = useStandIns('')
    const { status, stdout } = await runSetup(['--yes'])
    expect(status).toBe(0)
    expect(stdout).toContain('- Firestore-emulator til øvedatabasen, ca. 133 MB, fra Google')
    expect(readFileSync(file, 'utf8')).toBe('data')
  })

  it('gets it again when an interrupted download left half a file, but not when it is whole', async () => {
    const file = useStandIns('da')
    expect((await runSetup(['--yes'])).stdout).toContain('Henter Firestore-emulatoren')
    expect(readFileSync(file, 'utf8')).toBe('data')
    expect((await runSetup(['--yes'])).stdout).not.toContain('Henter')
  })

  it('is not finished when the file is not the expected one', async () => {
    useStandIns('', 'x')
    const { status, stderr } = await runSetup(['--yes'])
    expect(status).toBe(1)
    expect(stderr).toContain('Kunne ikke hente Firestore-emulatoren')
  })
})

describe('setup checking the GitHub rights', () => {
  const unchecked = 'Rettighederne i "gh" kunne ikke kontrolleres'
  const warning = 'ADVARSEL: "gh" er logget ind med administratorrettigheder'
  const allDone = 'Alt er på plads.'

  // Stands in for gh. The variables hold what the keys and the repository lookups answer. It only knows
  // the repository that origin points to, and only when nothing else is set.
  const fakeGh = `#!/bin/sh
if [ "$1" = "--version" ]; then
  [ -n "$FAKE_HANGS" ] && exec sleep 60
  exit 0
fi
case "$GH_REPO $*" in
  " api --hostname github.com repos/example/example/keys "*) answer="$FAKE_KEYS" ;;
  " api --hostname github.com repos/example/example "*) answer="$FAKE_REPO" ;;
  *) answer="wrong question: $GH_REPO $*" ;;
esac
[ "$answer" = "ok" ] && exit 0
echo "$answer" >&2
exit 1
`

  beforeEach(() => {
    useStandIns('data')
    chmodSync(write(join(root, 'bin', 'gh'), fakeGh), 0o755)
    execFileSync('git', ['init', '-q', project])
  })

  const onGitHub = 'https://github.com/example/example.git'
  const addRemote = (name: string, url: string) => execFileSync('git', ['-C', project, 'remote', 'add', name, url])

  function check(keys: string, repository = 'ok', { origin = onGitHub, env = {} } = {}) {
    if (origin) addRemote('origin', origin)
    const PATH = `${join(root, 'bin')}${delimiter}${process.env.PATH}`
    return runSetup([], { env: { PATH, FAKE_KEYS: keys, FAKE_REPO: repository, ...env } })
  }

  it('warns about an administrator login', async () => {
    const run = await check('ok')
    expect(run.status).toBe(0)
    expect(run.stdout).toContain(warning)
    expect(run.stdout).not.toContain(allDone)
  })

  it.each([
    ['a limited token', 'gh: Resource not accessible by personal access token (HTTP 403)'],
    ['a login without admin rights', 'gh: Not Found (HTTP 404)'],
  ])('is quiet for %s', async (_, keys) => {
    const run = await check(keys)
    expect(run.stdout).not.toContain(warning)
    expect(run.stdout).not.toContain(unchecked)
    expect(run.stdout).toContain(allDone)
  })

  it.each([
    ['a repository the login cannot see', 'gh: Not Found (HTTP 404)', 'gh: Not Found (HTTP 404)'],
    ['no connection', 'error connecting to api.github.com', 'ok'],
    ['being logged out', 'To get started with GitHub CLI, please run:  gh auth login', 'ok'],
    ['a rate limit', 'gh: API rate limit exceeded (HTTP 403)', 'ok'],
    ['a server error', 'gh: Server Error (HTTP 500)', 'ok'],
  ])('says it could not check after %s', async (_, keys, repository) => {
    const run = await check(keys, repository)
    expect(run.status).toBe(0)
    expect(run.stdout).toContain(unchecked)
    expect(run.stdout).not.toContain(allDone)
  })

  it.each([
    'https://github.com/example/example',
    'https://git@github.com/example/example.git/',
    'git@github.com:example/example.git',
    'ssh://git@github.com/example/example.git',
  ])('asks about origin at %s, whatever else points to a repository', async (origin) => {
    addRemote('another', 'https://github.com/other/other.git')
    const run = await check('ok', 'ok', { origin, env: { GH_REPO: 'other/other' } })
    expect(run.stdout).toContain(warning)
  })

  it('does not wait for gh when it never answers', async () => {
    const run = await check('ok', 'ok', { env: { FAKE_HANGS: 'yes' } })
    expect(run.status).toBe(0)
    expect(run.stdout).toContain(unchecked)
  })

  it.each([
    ['has no origin', ''],
    ['is a copy of a folder', '/some/github.com/example/example'],
    ['is somewhere else', 'https://example.com/github.com/example/example.git'],
  ])('says the check runs later when the project %s', async (_, origin) => {
    addRemote('another', onGitHub)
    const run = await check('ok', 'ok', { origin })
    expect(run.status).toBe(0)
    expect(run.stdout).toContain('kontrolleres, når projektet ligger på GitHub')
    expect(run.stdout).not.toContain(warning)
    expect(run.stdout).not.toContain(allDone)
  })
})
