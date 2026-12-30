// The Git hooks, tried with real Git in throwaway projects and a bare repository as the remote.
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, symlinkSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { createProject, git, link, removeProjects, repo, secretKey, webKey, write } from './project'

afterEach(removeProjects)

// Split, as no code may point into the folder.
const FOLDER = ['pri', 'vat'].join('')

// Neither the variables of a hook that runs these tests nor the user's own Git settings may count.
const environment = {
  ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_'))),
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_EDITOR: 'true',
}

/** Git as Claude or the user runs it, with the hooks switched on. */
function attempt(cwd: string, args: string[], env: Record<string, string | undefined> = environment) {
  const done = spawnSync('git', args, { cwd, env, encoding: 'utf8' })
  return { status: done.status, output: `${done.stdout}${done.stderr}` }
}

function succeed(cwd: string, ...args: string[]) {
  const done = attempt(cwd, args)
  expect(done.output).not.toMatch(/Kunne ikke|Afvist/)
  expect(done.status, done.output).toBe(0)
  return done.output
}

function refuse(cwd: string, args: string[], message: RegExp, env?: Record<string, string | undefined>) {
  const done = attempt(cwd, args, env)
  expect(done.output).toMatch(message)
  expect(done.output).not.toContain('no-verify')
  expect(done.status, done.output).not.toBe(0)
  return done.output
}

const head = (cwd: string, ref = 'HEAD') => git(cwd, 'rev-parse', ref).trim()

/** A project with the real hooks, one commit on main, and by default a branch for work. */
function createGuarded({ commit = true } = {}) {
  const root = createProject()
  cpSync(join(repo, 'scripts'), join(root, 'scripts'), { recursive: true })
  cpSync(join(repo, '.githooks'), join(root, '.githooks'), { recursive: true })
  cpSync(join(repo, '.gitleaks.toml'), join(root, '.gitleaks.toml'))
  write(root, '.gitignore', '.tools\n')
  link(root, '.tools')
  const settings = {
    'core.hooksPath': '.githooks',
    'commit.gpgSign': 'false',
    'tag.gpgSign': 'false',
    'user.name': 'Test',
    'user.email': 'test@example.com',
  }
  for (const [name, value] of Object.entries(settings)) git(root, 'config', name, value)
  if (commit) {
    git(root, 'add', '-A')
    git(root, 'commit', '-qm', 'first')
    git(root, 'switch', '-qc', 'work/test')
  }
  return root
}

function stage(root: string, file: string, content: string) {
  write(root, file, content)
  git(root, 'add', '-f', '--', file)
}

// Made here, so no key is ever stored in the project.
const body = () =>
  Array.from({ length: 4 }, (_, row) =>
    secretKey()
      .slice(4)
      .repeat(2)
      .slice(row, row + 64),
  )
// Split, so this file is not mistaken for a key itself.
const marker = (end: string) => ['-----', end, ' PRIV', 'ATE KEY-----'].join('')
const privateKey = () => [marker('BEGIN'), ...body(), marker('END'), ''].join('\n')

const ON_MAIN = /Der gemmes aldrig direkte på main.*git switch -c work\/<navn>/s
const SECRET = /Ligner en hemmelig nøgle/
const NOT_CHECKED = /Kunne ikke kontrollere.*npm run setup/s

describe('commit', () => {
  it('is refused on main and succeeds on a branch', () => {
    const root = createGuarded()
    git(root, 'switch', '-q', 'main')
    stage(root, 'notes.txt', 'hello\n')
    const before = head(root)
    refuse(root, ['commit', '-m', 'on main'], ON_MAIN)
    expect(head(root)).toBe(before)
    succeed(root, 'switch', '-qc', 'work/other')
    succeed(root, 'commit', '-qm', 'on a branch')
  })

  // "git switch Main" works on a Mac, and a commit there moves main.
  it('is refused on main however its name is written', () => {
    const root = createGuarded()
    git(root, 'symbolic-ref', 'HEAD', 'refs/heads/Main')
    stage(root, 'notes.txt', 'hello\n')
    refuse(root, ['commit', '-m', 'on Main'], ON_MAIN)
  })

  it('allows the very first commit, but not an orphan main beside other branches', () => {
    const empty = createGuarded({ commit: false })
    git(empty, 'add', '-A')
    succeed(empty, 'commit', '-qm', 'first')

    const root = createGuarded()
    git(root, 'branch', '-qD', 'main')
    // "git switch --orphan" would also remove the hooks from the folder.
    git(root, 'symbolic-ref', 'HEAD', 'refs/heads/main')
    stage(root, 'notes.txt', 'hello\n')
    refuse(root, ['commit', '-m', 'orphan'], ON_MAIN)
  })

  it('checks the very first commit for secrets too', () => {
    const root = createGuarded({ commit: false })
    stage(root, 'key.pem', privateKey())
    refuse(root, ['commit', '-m', 'first'], SECRET)
  })

  it('saves work in progress with type errors and failing tests', () => {
    const root = createGuarded()
    stage(root, 'src/broken.ts', 'export const count: number = "three"\n')
    stage(root, 'tests/broken.test.ts', "import { it } from 'vitest'\nit('fails', () => { throw new Error() })\n")
    succeed(root, 'commit', '-qm', 'work in progress')
  })

  it('is refused with a private key, without showing it', () => {
    const root = createGuarded()
    const key = privateKey()
    stage(root, 'docs/nøgle og mere.md', key)
    const output = refuse(root, ['commit', '-m', 'key'], SECRET)
    expect(output).toContain('docs/nøgle og mere.md')
    expect(output).not.toContain(key.split('\n')[1])
    stage(root, 'docs/nøgle og mere.md', 'no key here\n')
    succeed(root, 'commit', '-qm', 'no key')
  })

  it('looks at what is staged, not at the working copy', () => {
    const root = createGuarded()
    stage(root, 'config.txt', privateKey())
    write(root, 'config.txt', 'cleaned but not added\n')
    refuse(root, ['commit', '-m', 'staged key'], SECRET)

    stage(root, 'config.txt', 'clean\n')
    write(root, 'config.txt', privateKey())
    succeed(root, 'commit', '-qm', 'staged is clean')
  })

  it.each([['-a'], ['config.txt']])('looks at what "git commit %s" is about to save', (what) => {
    const root = createGuarded()
    stage(root, 'config.txt', 'clean\n')
    succeed(root, 'commit', '-qm', 'clean')
    write(root, 'config.txt', privateKey())
    refuse(root, ['commit', '-m', 'key', what], SECRET)
    write(root, 'config.txt', 'still clean\n')
    succeed(root, 'commit', '-qm', 'clean again', what)
  })

  it("allows Firebase's web key only in its own file", () => {
    const root = createGuarded()
    const config = `export const firebaseConfig = { apiKey: '${webKey()}' }\n`
    stage(root, 'src/other.ts', config)
    refuse(root, ['commit', '-m', 'key'], SECRET)
    git(root, 'rm', '-qf', 'src/other.ts')
    stage(root, 'src/data/firebaseConfig.ts', config)
    succeed(root, 'commit', '-qm', 'web key')
  })

  it('cannot be silenced by an allow comment or an ignore file', () => {
    const root = createGuarded()
    stage(root, 'config.txt', `token = "${secretKey()}" # ${['gitleaks', 'allow'].join(':')}\n`)
    refuse(root, ['commit', '-m', 'allowed'], SECRET)
    stage(root, '.gitleaksignore', 'anything\n')
    refuse(root, ['commit', '-m', 'ignored'], /\.gitleaksignore.*Slet den/s)
  })

  it.each([[`${FOLDER}/notes.txt`], [`${FOLDER.toUpperCase()}/notes.txt`], ['.env'], ['src/.env.local']])(
    'refuses %s',
    (file) => {
      const root = createGuarded()
      stage(root, file, 'nothing secret\n')
      refuse(root, ['commit', '-m', 'private'], /må ikke gemmes i Git.*git rm --cached/s)
      git(root, 'rm', '-qf', '--cached', '--', file)
      stage(root, 'env.md', 'nothing secret\n')
      succeed(root, 'commit', '-qm', 'ordinary')
    },
  )

  it('refuses while a private file is tracked, and lets the commit that removes it through', () => {
    const root = createGuarded()
    stage(root, '.env', 'A=1\n')
    git(root, 'commit', '-qm', 'slipped in')
    stage(root, 'notes.txt', 'hello\n')
    refuse(root, ['commit', '-m', 'more'], /\.env/)
    git(root, 'rm', '-q', '--cached', '.env')
    succeed(root, 'commit', '-qm', 'removed')
  })
})

describe('commit when the check cannot run', () => {
  it('is refused without gitleaks and succeeds when it is back', () => {
    const root = createGuarded()
    stage(root, 'notes.txt', 'hello\n')
    rmSync(join(root, '.tools'))
    refuse(root, ['commit', '-m', 'unchecked'], NOT_CHECKED)
    link(root, '.tools')
    succeed(root, 'commit', '-qm', 'checked')
  })

  it('is refused when gitleaks crashes', () => {
    const root = createGuarded()
    stage(root, 'notes.txt', 'hello\n')
    write(root, '.gitleaks.toml', 'this is not = [ toml\n')
    refuse(root, ['commit', '-m', 'unchecked'], NOT_CHECKED)
    cpSync(join(repo, '.gitleaks.toml'), join(root, '.gitleaks.toml'))
    succeed(root, 'commit', '-qm', 'checked')
  })

  it('finds node in the usual places with a short PATH, and refuses without it', () => {
    const root = createGuarded()
    stage(root, 'notes.txt', 'hello\n')
    const bin = join(dirname(root), 'bin')
    const home = join(dirname(root), 'home')
    mkdirSync(bin)
    mkdirSync(join(home, '.local', 'bin'), { recursive: true })
    const found = spawnSync('which', ['git'], { encoding: 'utf8' }).stdout.trim()
    symlinkSync(found, join(bin, 'git'))
    // The machine's own node must not be found, so the fixed folders point nowhere in this copy.
    const finder = join(root, '.githooks', 'run-node')
    const elsewhere = readFileSync(finder, 'utf8').replaceAll(/\/opt\/homebrew|\/usr\/local/g, '/nowhere')
    write(root, '.githooks/run-node', elsewhere)
    const short = { ...environment, PATH: `${bin}:/bin`, HOME: home }

    refuse(root, ['commit', '-m', 'no node'], /Node blev ikke fundet/, short)
    symlinkSync(process.execPath, join(home, '.local', 'bin', 'node'))
    const done = attempt(root, ['commit', '-m', 'node'], short)
    expect(done.status, done.output).toBe(0)
  })

  it('has hooks that Git can run', () => {
    // Git only hints and carries on when a hook is not executable.
    const listed = git(repo, 'ls-files', '-s', '.githooks/pre-commit', '.githooks/pre-push')
    expect(listed.match(/^100755 /gm)).toHaveLength(2)
  })
})

describe('commit in other places', () => {
  it('works from a subfolder', () => {
    const root = createGuarded()
    stage(root, 'docs/æ ø å/key.pem', privateKey())
    const folder = join(root, 'docs', 'æ ø å')
    refuse(folder, ['commit', '-m', 'key'], SECRET)
    stage(root, 'docs/æ ø å/key.pem', 'clean\n')
    succeed(folder, 'commit', '-qm', 'clean')
  })

  it('works in a linked worktree, which has no tools of its own', () => {
    const root = createGuarded()
    const linked = join(dirname(root), 'Ekstra træ')
    git(root, 'worktree', 'add', '-q', '-b', 'work/linked', linked)
    expect(existsSync(join(linked, '.tools'))).toBe(false)
    stage(linked, 'key.pem', privateKey())
    refuse(linked, ['commit', '-m', 'key'], SECRET)
    stage(linked, 'key.pem', 'clean\n')
    succeed(linked, 'commit', '-qm', 'clean')
  })

  function createConflict() {
    const root = createGuarded()
    stage(root, 'list.txt', 'ours\n')
    succeed(root, 'commit', '-qm', 'ours')
    git(root, 'switch', '-qc', 'work/theirs', 'main')
    stage(root, 'list.txt', 'theirs\n')
    succeed(root, 'commit', '-qm', 'theirs')
    git(root, 'switch', '-q', 'work/test')
    return root
  }

  it('works during a rebase, with its detached HEAD', () => {
    const root = createConflict()
    expect(attempt(root, ['rebase', 'work/theirs']).status).not.toBe(0)
    expect(attempt(root, ['symbolic-ref', '-q', 'HEAD']).status).toBe(1)
    stage(root, 'list.txt', 'both\n')
    succeed(root, 'commit', '-qm', 'resolved')
    succeed(root, 'rebase', '--continue')
  })

  it.each([['merge'], ['cherry-pick']])('works to finish a %s on a branch', (command) => {
    const root = createConflict()
    expect(attempt(root, [command, 'work/theirs']).status).not.toBe(0)
    stage(root, 'list.txt', 'both\n')
    succeed(root, 'commit', '--no-edit')
  })
})

describe('push', () => {
  function createRemote({ withMain = true } = {}) {
    const root = createGuarded()
    const remote = join(dirname(root), 'fjern.git')
    git(root, 'init', '-q', '--bare', remote)
    git(root, 'remote', 'add', 'origin', remote)
    if (withMain) succeed(root, 'push', '-q', 'origin', 'main')
    stage(root, 'notes.txt', 'hello\n')
    succeed(root, 'commit', '-qm', 'work')
    return { root, remote }
  }

  const refs = (remote: string) => git(remote, 'for-each-ref', '--format=%(refname) %(objectname)')
  const MAIN = /Der pushes aldrig til main.*git push -u origin work\/<navn>/s

  it('may create main on a remote that has none, once', () => {
    const { root, remote } = createRemote({ withMain: false })
    succeed(root, 'push', '-q', 'origin', 'main')
    expect(head(remote, 'main')).toBe(head(root, 'main'))
    const before = refs(remote)
    refuse(root, ['push', 'origin', 'HEAD:main'], MAIN)
    expect(refs(remote)).toBe(before)
  })

  it.each([
    [['HEAD:main']],
    [['+HEAD:main']],
    [['HEAD:refs/heads/main']],
    [['main']],
    [['+main']],
    [['work/test', 'main']],
    [['--all']],
    [['--mirror']],
    [[':main']],
    [['--delete', 'main']],
    [['--force', 'HEAD:main']],
  ])('refuses git push origin %j and changes nothing', (args) => {
    const { root, remote } = createRemote()
    // A main of its own that differs from the remote's, so --all and --mirror would move it.
    git(root, 'switch', '-q', 'main')
    stage(root, 'local.txt', 'local\n')
    git(root, 'commit', '-qm', 'slipped onto main')
    git(root, 'switch', '-q', 'work/test')
    const before = refs(remote)
    // --mirror takes no remote name after it in some versions of Git, so the remote comes last.
    refuse(root, ['push', ...args.filter((arg) => arg.startsWith('--')), 'origin', ...args.filter(isRef)], MAIN)
    expect(refs(remote)).toBe(before)
  })

  const isRef = (arg: string) => !arg.startsWith('--')

  it('allows a branch, and other tags than v-tags', () => {
    const { root, remote } = createRemote()
    git(root, 'tag', 'test-1')
    succeed(root, 'push', '-qu', 'origin', 'work/test', 'test-1')
    expect(head(remote, 'work/test')).toBe(head(root))
  })

  it.each([[['v1.0.0']], [['--tags']], [['--follow-tags', 'work/test']]])('refuses %j with a v-tag', (args) => {
    const { root, remote } = createRemote()
    git(root, 'tag', '-a', '-m', 'release', 'v1.0.0')
    const before = refs(remote)
    const options = args.filter((arg) => arg.startsWith('--'))
    const names = args.filter((arg) => !arg.startsWith('--'))
    refuse(root, ['push', ...options, 'origin', ...names], /Udgivelser laves af workflowet på GitHub/)
    expect(refs(remote)).toBe(before)
  })
})
