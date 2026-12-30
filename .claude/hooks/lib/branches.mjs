// Which branch a folder is on, read from Git's own files. Asking Git itself would take longer than the rest
// of the guard together.
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

function read(...path) {
  try {
    return readFileSync(join(...path), 'utf8').trim()
  } catch {
    return ''
  }
}

/** The .git folder that belongs to this folder. In a linked worktree .git is a file that points to it. */
function findGitFolder(folder) {
  const own = join(folder, '.git')
  if (existsSync(own)) {
    if (statSync(own).isDirectory()) return own
    return resolve(folder, read(own).replace(/^gitdir: /, ''))
  }
  const above = dirname(folder)
  return above === folder ? undefined : findGitFolder(above)
}

/** An empty text when no branch is open, such as in the middle of a rebase. */
export function openBranch(folder) {
  const git = findGitFolder(folder)
  return (git && /^ref: refs\/heads\/(.+)$/.exec(read(git, 'HEAD'))?.[1]) ?? ''
}

export function isBranch(folder, name) {
  const git = findGitFolder(folder)
  if (!git || !name) return false
  // Worktrees share their branches with the main folder.
  const shared = resolve(git, read(git, 'commondir') || '.')
  if (existsSync(join(shared, 'refs', 'heads', name))) return true
  return read(shared, 'packed-refs')
    .split('\n')
    .some((line) => line.endsWith(` refs/heads/${name}`))
}
