// Pinned command line tools that are not on npm. They live in <project>/.tools.
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream, createWriteStream, existsSync, readFileSync, realpathSync } from 'node:fs'
import { chmod, mkdir, mkdtemp, readdir, readlink, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve, sep } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const run = promisify(execFile)

export const projectRoot = fileURLToPath(new URL('../..', import.meta.url))
const defaultTarget = join(projectRoot, '.tools')
const defaultManifest = JSON.parse(readFileSync(new URL('../tools.json', import.meta.url), 'utf8'))
const platform = `${process.platform}-${process.arch}`

// Written inside an installed tool, so a new version in tools.json is noticed.
const marker = '.sha256'

export const toolNames = Object.keys(defaultManifest)

/** A failure that setup.mjs can explain to the user. The code says which kind. */
export class ToolError extends Error {
  constructor(code, message, options) {
    super(message, options)
    this.code = code
  }
}

export function toolInfo(name, manifest = defaultManifest) {
  const tool = manifest[name]
  if (!tool) throw new Error(`unknown tool: ${name}`)
  const entry = tool.platforms[platform]
  if (!entry) throw new ToolError('platform', `no ${name} build for ${platform}`)
  return { version: tool.version, source: tool.source, ...entry }
}

export function toolPath(name, { target = defaultTarget, manifest = defaultManifest } = {}) {
  return join(target, name, toolInfo(name, manifest).bin)
}

export function isInstalled(name, options = {}) {
  const { target = defaultTarget, manifest = defaultManifest } = options
  const markerFile = join(target, name, marker)
  if (!existsSync(toolPath(name, options)) || !existsSync(markerFile)) return false
  return readFileSync(markerFile, 'utf8') === toolInfo(name, manifest).sha256
}

export async function verifyChecksum(file, sha256) {
  const hash = createHash('sha256')
  await pipeline(createReadStream(file), hash)
  return hash.digest('hex') === sha256.toLowerCase()
}

/** Downloads, verifies and unpacks a tool. Nothing is put in place unless all of it succeeds. */
export async function installTool(name, { target = defaultTarget, manifest = defaultManifest } = {}) {
  const { url, sha256, bin } = toolInfo(name, manifest)
  await mkdir(target, { recursive: true })
  await removeLeftovers(name, target)
  const work = await mkdtemp(join(target, `.tmp-${name}-`))
  try {
    const file = join(work, 'download')
    await download(url, file)
    if (!(await verifyChecksum(file, sha256))) throw new ToolError('checksum', `checksum mismatch for ${name}`)

    const staging = join(work, 'content')
    await mkdir(staging)
    await explain('unpack', async () => {
      if (url.endsWith('.tar.gz')) {
        await unpack(file, staging)
      } else {
        await rename(file, join(staging, bin))
      }
      await chmod(join(staging, bin), 0o755)
    })
    await writeFile(join(staging, marker), sha256)

    const destination = join(target, name)
    await rm(destination, { recursive: true, force: true })
    await rename(staging, destination)
  } finally {
    await rm(work, { recursive: true, force: true })
  }
}

async function removeLeftovers(name, target) {
  const leftovers = (await readdir(target)).filter((entry) => entry.startsWith(`.tmp-${name}-`))
  await Promise.all(leftovers.map((entry) => rm(join(target, entry), { recursive: true, force: true })))
}

async function explain(code, step) {
  try {
    await step()
  } catch (error) {
    // fetch hides the actual reason, such as a refused connection, in the cause.
    const reason = error.cause?.message ? `${error.message}: ${error.cause.message}` : error.message
    throw new ToolError(code, reason, { cause: error })
  }
}

async function download(url, file) {
  await explain('download', async () => pipeline(await open(url), createWriteStream(file)))
}

async function open(url) {
  // fetch does not read file: URLs, which the tests use instead of the network.
  if (url.startsWith('file:')) return createReadStream(new URL(url))
  const response = await fetch(url, { signal: AbortSignal.timeout(10 * 60_000) })
  if (!response.ok) throw new Error(`download failed with HTTP ${response.status}: ${url}`)
  return Readable.fromWeb(response.body)
}

async function unpack(archive, staging) {
  const { stdout } = await run('tar', ['-tzf', archive], { maxBuffer: 16 * 1024 * 1024 })
  const escaping = stdout.split('\n').find((entry) => entry.startsWith('/') || entry.split('/').includes('..'))
  if (escaping) throw new Error(`unsafe path in archive: ${escaping}`)
  await run('tar', ['-xzf', archive, '-C', staging])
  await rejectEscapingLinks(staging)
}

// Some tools ship relative symlinks, which are fine as long as they stay inside.
async function rejectEscapingLinks(staging) {
  const inside = realpathSync(staging) + sep
  for (const entry of await readdir(staging, { recursive: true, withFileTypes: true })) {
    if (!entry.isSymbolicLink()) continue
    const link = join(entry.parentPath, entry.name)
    const pointsAt = resolve(realpathSync(dirname(link)), await readlink(link))
    const real = existsSync(link) ? realpathSync(link) : pointsAt
    if (!real.startsWith(inside)) throw new Error(`unsafe link in archive: ${entry.name}`)
  }
}
