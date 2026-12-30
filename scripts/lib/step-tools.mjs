// What the steps in steps.mjs have in common.
import { existsSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, relative, sep } from 'node:path'
import { runCommand } from './run-command.mjs'
import { projectRoot } from './tools.mjs'

export const root = projectRoot

/**
 * Folders that a later plan creates. Until then their steps are "ikke relevant endnu".
 * The plan that creates a folder removes it here. From then on a missing folder is an error,
 * so the tests in it cannot disappear unnoticed.
 *
 * @type {string[]}
 */
export const NOT_CREATED_YET = []

// A set, since the list may be empty: the code rules take a look into an empty list for a mistake.
const notCreated = new Set(NOT_CREATED_YET)
export const isNotCreatedYet = (folder) => notCreated.has(folder) && !existsSync(join(root, folder))

/** GitHub is about to put an earlier release back. See deploy.yml. */
export const isRollback = process.env.ROLLBACK === 'true'

export const node = (args, options) => runCommand(process.execPath, args, { cwd: root, ...options })
export const localPath = (path) => relative(root, path).split(sep).join('/')

/** The end of what a program said, which is where the reason for stopping is. */
function lastWords({ problem, stderr, stdout }) {
  const said = (stderr.trim() || stdout.trim()).split('\n').slice(-15).join('\n')
  return [problem, said].filter(Boolean).join('\n')
}

export const failed = (file, message, result) => ({ file, message: `${message}\n${lastWords(result)}` })

export async function withTemporaryFolder(work) {
  const folder = await mkdtemp(join(tmpdir(), 'laesel-check-'))
  try {
    return await work(folder)
  } finally {
    await rm(folder, { recursive: true, force: true })
  }
}
