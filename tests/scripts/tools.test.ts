import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { gzipSync } from 'node:zlib'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { installTool, isInstalled, toolPath, verifyChecksum } from '../../scripts/lib/tools.mjs'

const repo = fileURLToPath(new URL('../..', import.meta.url))
const platform = `${process.platform}-${process.arch}`
const sha256 = (data: Buffer | string) => createHash('sha256').update(data).digest('hex')

let root: string
let target: string

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'laesel-'))
  target = join(root, 'Læsel projekt', '.tools')
})

afterEach(() => {
  vi.unstubAllGlobals()
  rmSync(root, { recursive: true, force: true })
})

function write(path: string, data: Buffer | string) {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, data)
  return path
}

/** A manifest with one tool, served from a local file URL. */
function manifestFor(file: string, bin: string, hash = sha256(readFileSync(file))) {
  return {
    gitleaks: {
      version: '1.0.0',
      platforms: { [platform]: { url: pathToFileURL(file).href, sha256: hash, size: 1, bin } },
    },
  }
}

function archiveOf(build: (dir: string) => void) {
  const dir = join(root, 'source')
  mkdirSync(dir)
  build(dir)
  const archive = join(root, 'tool.tar.gz')
  execFileSync('tar', ['-czf', archive, '-C', dir, '.'])
  return archive
}

/** tar refuses to create unsafe names, so the header is written by hand. */
function archiveWithEntry(name: string) {
  const header = Buffer.alloc(512)
  header.write(name, 0)
  header.write('0000644\0', 100)
  header.write('0000000\0', 108)
  header.write('0000000\0', 116)
  header.write('00000000000\0', 124)
  header.write('00000000000\0', 136)
  header.write('        ', 148)
  header.write('0', 156)
  header.write('ustar\u000000', 257)
  const checksum = header.reduce((sum, byte) => sum + byte, 0)
  header.write(`${checksum.toString(8).padStart(6, '0')}\0 `, 148)
  return write(join(root, 'evil.tar.gz'), gzipSync(Buffer.concat([header, Buffer.alloc(1024)])))
}

describe('verifyChecksum', () => {
  it('rejects a file whose checksum differs', async () => {
    const file = write(join(root, 'file'), 'content')
    expect(await verifyChecksum(file, 'deadbeef')).toBe(false)
  })

  it('works in a folder named "Læsel projekt"', async () => {
    const fileInThatFolder = write(join(root, 'Læsel projekt', 'file'), 'content')
    expect(await verifyChecksum(fileInThatFolder, sha256('content'))).toBe(true)
  })
})

describe('installTool', () => {
  it('leaves no tool behind when the checksum is wrong', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(new Response('tampered')))
    await expect(installTool('gitleaks', { target })).rejects.toThrow(/checksum/)
    expect(existsSync(join(target, 'gitleaks'))).toBe(false)
    expect(readdirSync(target)).toEqual([])
  })

  it('unpacks an archive into a path with spaces and æøå', async () => {
    const archive = archiveOf((dir) => write(join(dir, 'bin', 'gitleaks'), 'binary'))
    const manifest = manifestFor(archive, 'bin/gitleaks')
    await installTool('gitleaks', { target, manifest })
    expect(readFileSync(join(target, 'gitleaks', 'bin', 'gitleaks'), 'utf8')).toBe('binary')
    expect(isInstalled('gitleaks', { target, manifest })).toBe(true)
    expect(readdirSync(target)).toEqual(['gitleaks'])
  })

  it('installs a plain binary as an executable file', async () => {
    const file = write(join(root, 'download'), '#!/bin/sh\necho ran\n')
    const manifest = manifestFor(file, 'gitleaks')
    await installTool('gitleaks', { target, manifest })
    expect(execFileSync(join(target, 'gitleaks', 'gitleaks'), { encoding: 'utf8' })).toBe('ran\n')
  })

  it('recovers from an interrupted download', async () => {
    write(join(target, '.tmp-gitleaks-old', 'download'), 'half')
    const manifest = manifestFor(write(join(root, 'download'), 'binary'), 'gitleaks')
    await installTool('gitleaks', { target, manifest })
    expect(readdirSync(target)).toEqual(['gitleaks'])
  })

  it('treats a tool from an older manifest as missing and replaces it', async () => {
    const old = manifestFor(write(join(root, 'old'), 'old'), 'gitleaks')
    const next = manifestFor(write(join(root, 'new'), 'new'), 'gitleaks')
    await installTool('gitleaks', { target, manifest: old })
    expect(isInstalled('gitleaks', { target, manifest: next })).toBe(false)
    await installTool('gitleaks', { target, manifest: next })
    expect(readFileSync(join(target, 'gitleaks', 'gitleaks'), 'utf8')).toBe('new')
  })

  // Two levels up from the staging folder is the tools folder, which cleanup does not remove.
  it.each(['../../escaped', 'absolute'])('writes nothing outside the staging folder for entry %s', async (entry) => {
    const outside = entry === 'absolute' ? join(root, 'escaped') : join(target, 'escaped')
    const manifest = manifestFor(archiveWithEntry(entry === 'absolute' ? outside : entry), 'gitleaks')
    await expect(installTool('gitleaks', { target, manifest })).rejects.toThrow(/unsafe/)
    expect(existsSync(outside)).toBe(false)
    expect(readdirSync(target)).toEqual([])
  })

  it('rejects a symlink that leaves the tool folder', async () => {
    const archive = archiveOf((dir) => symlinkSync(root, join(dir, 'gitleaks')))
    const manifest = manifestFor(archive, 'gitleaks')
    await expect(installTool('gitleaks', { target, manifest })).rejects.toThrow(/unsafe/)
    expect(readdirSync(target)).toEqual([])
  })
})

describe('tools.json', () => {
  interface Manifest {
    [tool: string]: { platforms: Record<string, { url: string; sha256: string }> }
  }
  const manifest = JSON.parse(readFileSync(join(repo, 'scripts', 'tools.json'), 'utf8')) as Manifest

  it('pins every tool for every platform', () => {
    expect(new Set(Object.keys(manifest))).toEqual(
      new Set(['actionlint', 'gitleaks', 'java', 'osv-scanner', 'rtk', 'zizmor']),
    )
    for (const tool of Object.values(manifest)) {
      expect(new Set(Object.keys(tool.platforms))).toEqual(new Set(['darwin-arm64', 'darwin-x64', 'linux-x64']))
      for (const entry of Object.values(tool.platforms)) {
        expect(entry.url).toMatch(/^https:\/\/github\.com\//)
        expect(entry.sha256).toMatch(/^[0-9a-f]{64}$/)
      }
    }
  })

  it('gives the path of the java executable inside the project', () => {
    expect(toolPath('java').startsWith(join(repo, '.tools', 'java'))).toBe(true)
    expect(toolPath('java').endsWith(join('bin', 'java'))).toBe(true)
  })
})

describe('setup without a terminal', () => {
  function runSetup(...args: string[]) {
    const project = join(root, 'Læsel projekt')
    cpSync(join(repo, 'scripts'), join(project, 'scripts'), { recursive: true })
    const run = spawnSync(process.execPath, [join(project, 'scripts', 'setup.mjs'), ...args], { encoding: 'utf8' })
    return { ...run, project }
  }

  it('stops in Danish before downloading when --yes is missing', () => {
    const run = runSetup('--only=gitleaks')
    expect(run.status).toBe(1)
    expect(run.stderr).toContain('npm run setup -- --yes')
    expect(run.stdout).toContain('gitleaks')
    expect(existsSync(join(run.project, '.tools'))).toBe(false)
  })

  it('rejects an unknown tool name in Danish', () => {
    const run = runSetup('--only=nope', '--yes')
    expect(run.status).toBe(1)
    expect(run.stderr).toContain('Ukendt værktøj: nope')
  })

  it('gets only what is asked for, also when that is not one of the pinned tools', () => {
    // The browser comes with a package, and this copy of the project has none.
    const browser = runSetup('--only=chromium', '--yes')
    expect(browser.stderr).toContain('Pakkerne mangler. Kør først: npm ci')
    const emulator = runSetup('--only=emulator')
    expect(emulator.stdout + emulator.stderr).not.toMatch(/gitleaks|Chromium/)
  })
})
