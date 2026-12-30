// The files the checks look at: everything Git tracks or would add. An ignored file among the code
// is not looked at, but reported by scripts/checks/ignored-files.mjs.
import { lstat, readFile, readlink } from 'node:fs/promises'
import { basename, extname, join } from 'node:path'
import { runCommand } from './run-command.mjs'

// Broken on purpose, and used by tests/scripts/checks.test.ts.
const VIOLATIONS = 'tests/fixtures/violations/'

export async function git(root, ...args) {
  const result = await runCommand('git', args, { cwd: root, timeout: 60_000 })
  if (!result.ok) throw new Error(`git ${args[0]}: ${result.problem ?? result.stderr.trim()}`)
  return result.stdout
}

/** The same order on every machine, whatever its language is. */
export const byCode = (a, b) => (a < b ? -1 : Number(a > b))

const exists = (path) =>
  lstat(path).then(
    () => true,
    () => false,
  )

/** All files, also the deliberate violations. Paths use / and are relative to root. */
export async function listAllFiles(root) {
  // -z keeps names with æ, ø and å readable. A deleted file is still listed until it is committed.
  const output = await git(root, 'ls-files', '-z', '--cached', '--others', '--exclude-standard')
  const names = [...new Set(output.split('\0'))].filter(Boolean).toSorted(byCode)
  const present = await Promise.all(names.map((name) => exists(join(root, name))))
  const files = names.filter((_, index) => present[index])
  if (files.length === 0) throw new Error('Git fandt ingen filer at kontrollere.')
  return files
}

const CODE_FOLDERS = ['src', 'tests', 'scripts', 'eslint', 'public', '.github']

/** Files among the code that Git ignores. The Mac's own .DS_Store files mean nothing. */
export async function listIgnoredFiles(root) {
  const output = await git(root, 'ls-files', '-z', '--others', '--ignored', '--exclude-standard', '--', ...CODE_FOLDERS)
  return output
    .split('\0')
    .filter((file) => file && basename(file) !== '.DS_Store')
    .toSorted(byCode)
}

export async function listFiles(root) {
  return (await listAllFiles(root)).filter((file) => !file.startsWith(VIOLATIONS))
}

/** For a link the content is the path it points to, which is also what Git stores. */
export async function readContent(root, file) {
  const path = join(root, file)
  const info = await lstat(path)
  if (info.isSymbolicLink()) return Buffer.from(await readlink(path))
  if (info.isDirectory()) return Buffer.from('') // another repository inside this one
  return readFile(path)
}

const isBinary = (content) => content.subarray(0, 8000).includes(0)

/** The text of a file, or an empty text for a binary file. */
export async function readText(root, file) {
  const content = await readContent(root, file)
  return isBinary(content) ? '' : content.toString('utf8').normalize('NFC')
}

export const isDocument = (file) => extname(file).toLowerCase() === '.md' || /^(docs|\.claude)\//.test(file)

/**
 * Looks for patterns in the text of each file, across lines.
 * Every pattern is { pattern: RegExp with the g flag, message: string or (match) => string },
 * and may have accept: (match) => true for a match that is fine after all.
 */
export async function searchFiles(root, files, patterns) {
  const perFile = await Promise.all(
    files.map(async (file) => {
      const text = await readText(root, file)
      return patterns.flatMap(({ pattern, message, accept = () => false }) =>
        [...text.matchAll(pattern)]
          .filter((match) => !accept(match))
          .map((match) => ({
            file,
            line: lineOf(text, match.index),
            message: typeof message === 'function' ? message(match) : message,
          })),
      )
    }),
  )
  return perFile.flat()
}

export function lineOf(text, index) {
  return text.slice(0, index).split('\n').length
}
