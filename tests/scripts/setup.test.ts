import { execFile, execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { chmodSync, cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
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

describe('setup checking the GitHub rights', () => {
  const unchecked = 'Rettighederne i "gh" kunne ikke kontrolleres'
  const warning = 'ADVARSEL: "gh" er logget ind med administratorrettigheder'
  const allDone = 'Alt er på plads.'

  // Stands in for gh. The two variables hold what the keys and the repository lookups answer.
  const fakeGh = `#!/bin/sh
[ "$1" = "--version" ] && exit 0
case "$2" in
  */keys) answer="$FAKE_KEYS" ;;
  *) answer="$FAKE_REPO" ;;
esac
[ "$answer" = "ok" ] && exit 0
echo "$answer" >&2
exit 1
`

  beforeEach(() => {
    write(join(project, 'scripts', 'tools.json'), '{}')
    const browser = join(root, 'browser')
    write(join(browser, 'INSTALLATION_COMPLETE'), '')
    const location = JSON.stringify(`  Install location:    ${browser}`)
    write(join(project, 'node_modules', '@playwright', 'test', 'cli.js'), `console.log(${location})`)
    chmodSync(write(join(root, 'bin', 'gh'), fakeGh), 0o755)
    execFileSync('git', ['init', '-q', project])
  })

  function check(keys: string, repository = 'ok', { remote = true } = {}) {
    if (remote) {
      execFileSync('git', ['-C', project, 'remote', 'add', 'origin', 'https://github.com/example/example.git'])
    }
    const PATH = `${join(root, 'bin')}${delimiter}${process.env.PATH}`
    return runSetup([], { env: { PATH, FAKE_KEYS: keys, FAKE_REPO: repository } })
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

  it('says the check runs later when the project is not on GitHub yet', async () => {
    const run = await check('ok', 'ok', { remote: false })
    expect(run.status).toBe(0)
    expect(run.stdout).toContain('kontrolleres, når projektet ligger på GitHub')
    expect(run.stdout).not.toContain(warning)
    expect(run.stdout).not.toContain(allDone)
  })
})
