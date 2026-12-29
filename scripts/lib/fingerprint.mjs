// One value that changes whenever something changes that could change the result of the checks.
import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { byCode, git, listAllFiles, listIgnoredFiles, readContent } from './files.mjs'
import { projectRoot, toolNames } from './tools.mjs'

const orMissing = (promise) => promise.catch(() => 'missing')

/** Ignored files that still take part: settings for the build, installed packages and tools. */
async function ignoredInputs(root) {
  const settings = (await readdir(root)).filter((name) => name.startsWith('.env')).toSorted(byCode)
  return [
    ...settings,
    join('node_modules', '.package-lock.json'),
    ...toolNames.map((name) => join('.tools', name, '.sha256')),
  ]
}

export async function fingerprint(root = projectRoot) {
  const hash = createHash('sha256')
  // The length in front keeps two values from running together.
  const add = (name, value) => {
    const content = Buffer.from(value)
    hash.update(`${name}\0${content.length}\0`).update(content)
  }

  add('node', `${process.version} ${process.platform} ${process.arch}`)
  const names = Object.keys(process.env)
    .filter((name) => name.startsWith('VITE_'))
    .toSorted(byCode)
  add('settings', JSON.stringify(names.map((name) => [name, process.env[name]])))
  // The history is searched for secrets, and the quick check compares with main.
  add('commit', await orMissing(git(root, 'rev-parse', '--verify', '--quiet', 'HEAD')))
  add('main', await orMissing(git(root, 'rev-parse', '--verify', '--quiet', 'refs/heads/main')))

  // A hidden file is an error in itself, so it has to count as well.
  const files = [...(await listAllFiles(root)), ...(await listIgnoredFiles(root))]
  const contents = await Promise.all(files.map((file) => readContent(root, file)))
  files.forEach((file, index) => add(`file ${file}`, contents[index]))

  const inputs = await ignoredInputs(root)
  const values = await Promise.all(inputs.map((name) => orMissing(readFile(join(root, name)))))
  inputs.forEach((name, index) => add(`ignored ${name}`, values[index]))
  return hash.digest('hex')
}
