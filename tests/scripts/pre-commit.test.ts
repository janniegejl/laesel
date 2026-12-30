// The Git hooks, tried with real Git in throwaway projects and a bare repository as the remote.
import { execFile, spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, symlinkSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { createProject, git, link, removeProjects, repo, secretKey, webKey, write } from './project'

afterAll(removeProjects)

// The project's limit of 2 gives about 16 s for this file. Nearly all the time is spent waiting for
// Git, one short program after another.
vi.setConfig({ maxConcurrency: 3 })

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
  return new Promise<{ status: unknown; output: string }>((done) => {
    execFile('git', args, { cwd, env, encoding: 'utf8' }, (error, stdout, stderr) => {
      done({ status: error ? error.code : 0, output: `${stdout}${stderr}` })
    })
  })
}

async function succeed(cwd: string, ...args: string[]) {
  const done = await attempt(cwd, args)
  expect(done.output).not.toMatch(/Kunne ikke|Afvist/)
  expect(done.status, done.output).toBe(0)
}

async function refuse(cwd: string, args: string[], message: RegExp, env?: Record<string, string | undefined>) {
  const done = await attempt(cwd, args, env)
  expect(done.output).toMatch(message)
  expect(done.output).not.toContain('no-verify')
  expect(done.status, done.output).not.toBe(0)
  return done.output
}

const head = (cwd: string, ref = 'HEAD') => git(cwd, 'rev-parse', ref).trim()

/** The real hooks and settings in a new project, on main and with nothing committed. */
function createUncommitted() {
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
  return root
}

let template: string | undefined

/** A project with one commit on main, on a branch for work. Copied, as that is quicker than making it. */
function createGuarded() {
  if (template === undefined) {
    template = createUncommitted()
    git(template, 'add', '-A')
    git(template, 'commit', '-qm', 'first')
    git(template, 'switch', '-qc', 'work/test')
  }
  const root = createProject()
  cpSync(template, root, { recursive: true, preserveTimestamps: true })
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

describe.concurrent('commit', () => {
  it('is refused on main and succeeds on a branch', async () => {
    const root = createGuarded()
    git(root, 'switch', '-q', 'main')
    stage(root, 'notes.txt', 'hello\n')
    const before = head(root)
    await refuse(root, ['commit', '-m', 'on main'], ON_MAIN)
    expect(head(root)).toBe(before)
    await succeed(root, 'switch', '-qc', 'work/other')
    await succeed(root, 'commit', '-qm', 'on a branch')
  })

  // "git switch Main" works on a Mac, and a commit there moves main.
  it('is refused on main however its name is written', async () => {
    const root = createGuarded()
    git(root, 'symbolic-ref', 'HEAD', 'refs/heads/Main')
    stage(root, 'notes.txt', 'hello\n')
    await refuse(root, ['commit', '-m', 'on Main'], ON_MAIN)
  })

  it('allows the very first commit, but not an orphan main beside other branches', async () => {
    const empty = createUncommitted()
    git(empty, 'add', '-A')
    await succeed(empty, 'commit', '-qm', 'first')

    const root = createGuarded()
    git(root, 'branch', '-qD', 'main')
    // "git switch --orphan" would also remove the hooks from the folder.
    git(root, 'symbolic-ref', 'HEAD', 'refs/heads/main')
    stage(root, 'notes.txt', 'hello\n')
    await refuse(root, ['commit', '-m', 'orphan'], ON_MAIN)
  })

  it('checks the very first commit for secrets too', async () => {
    const root = createUncommitted()
    stage(root, 'key.txt', privateKey())
    await refuse(root, ['commit', '-m', 'first'], SECRET)
  })

  it('saves work in progress with type errors and failing tests', async () => {
    const root = createGuarded()
    stage(root, 'src/broken.ts', 'export const count: number = "three"\n')
    stage(root, 'tests/broken.test.ts', "import { it } from 'vitest'\nit('fails', () => { throw new Error() })\n")
    await succeed(root, 'commit', '-qm', 'work in progress')
  })

  it('is refused with a private key, without showing it', async () => {
    const root = createGuarded()
    const key = privateKey()
    stage(root, 'docs/nøgle og mere.md', key)
    const output = await refuse(root, ['commit', '-m', 'key'], SECRET)
    expect(output).toContain('docs/nøgle og mere.md')
    expect(output).not.toContain(key.split('\n')[1])
    stage(root, 'docs/nøgle og mere.md', 'no key here\n')
    await succeed(root, 'commit', '-qm', 'no key')
  })

  it('looks at what is staged, not at the working copy', async () => {
    const root = createGuarded()
    stage(root, 'config.txt', privateKey())
    write(root, 'config.txt', 'cleaned but not added\n')
    await refuse(root, ['commit', '-m', 'staged key'], SECRET)

    stage(root, 'config.txt', 'clean\n')
    write(root, 'config.txt', privateKey())
    await succeed(root, 'commit', '-qm', 'staged is clean')
  })

  it.each([['-a'], ['config.txt']])('looks at what "git commit %s" is about to save', async (what) => {
    const root = createGuarded()
    stage(root, 'config.txt', 'clean\n')
    await succeed(root, 'commit', '-qm', 'clean')
    write(root, 'config.txt', privateKey())
    await refuse(root, ['commit', '-m', 'key', what], SECRET)
    write(root, 'config.txt', 'still clean\n')
    await succeed(root, 'commit', '-qm', 'clean again', what)
  })

  it("allows Firebase's web key only in its own file", async () => {
    const root = createGuarded()
    const config = `export const firebaseConfig = { apiKey: '${webKey()}' }\n`
    stage(root, 'src/other.ts', config)
    await refuse(root, ['commit', '-m', 'key'], SECRET)
    git(root, 'rm', '-qf', 'src/other.ts')
    stage(root, 'src/data/firebaseConfig.ts', config)
    await succeed(root, 'commit', '-qm', 'web key')
  })

  it('cannot be silenced by an allow comment or an ignore file', async () => {
    const root = createGuarded()
    stage(root, 'config.txt', `token = "${secretKey()}" # ${['gitleaks', 'allow'].join(':')}\n`)
    await refuse(root, ['commit', '-m', 'allowed'], SECRET)
    stage(root, '.gitleaksignore', 'anything\n')
    await refuse(root, ['commit', '-m', 'ignored'], /\.gitleaksignore.*Slet den/s)
  })

  it('refuses private files and keys to service accounts by name', async () => {
    const root = createGuarded()
    const files = [
      `${FOLDER}/notes.txt`,
      `web/${FOLDER.toUpperCase()}/notes.txt`,
      '.env',
      'src/.env.local',
      'my-service-account.json',
      // Files made to hold keys, also when the rest of the name looks like an archive.
      'cert/real.brand.p12',
      'KEY.PEM',
    ]
    for (const file of files) stage(root, file, 'nothing secret\n')
    const output = await refuse(root, ['commit', '-m', 'private'], /må ikke gemmes i Git.*git rm --cached/s)
    for (const file of files) expect(output).toContain(`${file} må ikke`)
    git(root, 'rm', '-qf', '--cached', '--', ...files)
    stage(root, 'env.md', 'nothing secret\n')
    stage(root, 'src/keyboard.ts', 'nothing secret\n')
    stage(root, 'src/book.key.ts', 'nothing secret\n')
    await succeed(root, 'commit', '-qm', 'ordinary')
  })

  it('gives advice that also works from a subfolder', async () => {
    const root = createGuarded()
    stage(root, 'src/.env', 'A=1\n')
    stage(root, 'docs/notes.md', 'hello\n')
    const folder = join(root, 'docs')
    const output = await refuse(folder, ['commit', '-m', 'private'], /src\/\.env/)
    const advised = /git rm --cached -- "([^"]+)"/.exec(output)?.[1] ?? 'no advice'
    await succeed(folder, 'rm', '-q', '--cached', '--', advised)
    await succeed(folder, 'commit', '-qm', 'ordinary')
  })

  it('refuses while a private file is tracked, and lets the commit that removes it through', async () => {
    const root = createGuarded()
    stage(root, '.env', 'A=1\n')
    git(root, 'commit', '-qm', 'slipped in')
    stage(root, 'notes.txt', 'hello\n')
    await refuse(root, ['commit', '-m', 'more'], /\.env/)
    git(root, 'rm', '-q', '--cached', '.env')
    await succeed(root, 'commit', '-qm', 'removed')
  })
})

// gitleaks on its own passes over these, by their name or by how they begin.
describe.concurrent('commit of files that gitleaks would skip', () => {
  const SKIPPED = [
    'src/x.browser.ts',
    'styles/x.brand.css',
    'backup.zip.json',
    'nul bytes æøå.dat',
    '.browserslistrc',
    'report.txt',
    'package-lock.json',
  ]
  const content = (file: string, text: string) => {
    if (file.startsWith('nul')) return `\0\0\n${text}`
    return file === 'report.txt' ? `%PDF-1.7\n${text}` : text
  }

  it('finds a key in every one, says where, and accepts them clean', async () => {
    const root = createGuarded()
    for (const file of SKIPPED) stage(root, file, content(file, `token = "${secretKey()}"\n`))
    const output = await refuse(root, ['commit', '-m', 'keys'], SECRET)
    for (const file of SKIPPED) {
      const line = file.startsWith('nul') || file === 'report.txt' ? 2 : 1
      expect(output).toContain(`${file}:${line}: `)
    }
    for (const file of SKIPPED) stage(root, file, content(file, 'clean\n'))
    await succeed(root, 'commit', '-qm', 'clean')
  })

  it('refuses archives by name and by content', async () => {
    const root = createGuarded()
    const before = 'x'.repeat(257)
    const archives = {
      'backup.zip': 'x',
      'src/data.tar.gz': 'x',
      'notes.txt': 'PK\u0003\u0004rest',
      // The two ways a tar file is marked.
      'posix.txt': `${before}ustar\u000000`,
      'gnu.txt': `${before}ustar  \u0000`,
    }
    for (const [file, bytes] of Object.entries(archives)) stage(root, file, bytes)
    const output = await refuse(root, ['commit', '-m', 'archives'], /pakket fil/)
    for (const file of Object.keys(archives)) expect(output).toContain(`${file}: `)
    git(root, 'rm', '-qf', '--cached', '--', 'backup.zip', 'src/data.tar.gz', 'posix.txt', 'gnu.txt')
    stage(root, 'notes.txt', 'PK is short for pakke\n')
    stage(root, 'wind.txt', `${before.slice(1)}gustar and more\n`)
    await succeed(root, 'commit', '-qm', 'no archives')
  })

  it('refuses large files by size, except the list of packages', async () => {
    const root = createGuarded()
    const large = 'a line of text\n'.repeat(40_000)
    stage(root, 'large.txt', large)
    stage(root, 'package-lock.json', large)
    const output = await refuse(root, ['commit', '-m', 'large'], /large\.txt: .*grænsen er 500 KB/)
    expect(output).not.toContain('package-lock.json')
    git(root, 'rm', '-qf', '--cached', 'large.txt')
    await succeed(root, 'commit', '-qm', 'list of packages')
  })

  it('reads both of two names that differ only in case, and entries left out of the folder', async () => {
    const root = createGuarded()
    stage(root, 'readme.md', `token = "${secretKey()}"\n`)
    const clean = git(root, 'hash-object', '-w', '.gitignore').trim()
    git(root, 'update-index', '--add', '--cacheinfo', `100644,${clean},README.md`)
    git(root, 'update-index', '--skip-worktree', 'readme.md')
    await refuse(root, ['commit', '-m', 'key'], /readme\.md:1: Ligner/)
    git(root, 'update-index', '--no-skip-worktree', 'readme.md')
    stage(root, 'readme.md', 'clean\n')
    git(root, 'update-index', '--skip-worktree', 'readme.md')
    await succeed(root, 'commit', '-qm', 'clean')
  })
})

describe.concurrent('merge', () => {
  /** Two branches that have both moved on, so a merge between them makes a commit of its own. */
  function createDiverged(theirs: string) {
    const root = createGuarded()
    git(root, 'switch', '-qc', 'work/theirs')
    stage(root, 'theirs.txt', theirs)
    git(root, 'commit', '-qm', 'theirs')
    git(root, 'switch', '-q', 'work/test')
    stage(root, 'ours.txt', 'ours\n')
    git(root, 'commit', '-qm', 'ours')
    return root
  }

  it('is refused into main, and succeeds into a branch', async () => {
    const root = createDiverged('clean\n')
    git(root, 'switch', '-q', 'main')
    const before = head(root)
    const advice = /git merge --abort.*aldrig direkte på main/s
    const output = await refuse(root, ['merge', '--no-ff', '-m', 'm', 'work/theirs'], advice)
    expect(output.match(/--abort/g)).toHaveLength(1)
    expect(head(root)).toBe(before)
    await succeed(root, 'merge', '--abort')
    await succeed(root, 'switch', '-q', 'work/test')
    await succeed(root, 'merge', '-m', 'm', 'work/theirs')
  })

  it('is refused when it brings a key into a branch', async () => {
    const root = createDiverged(`token = "${secretKey()}"\n`)
    const before = head(root)
    await refuse(root, ['merge', '-m', 'm', 'work/theirs'], /git merge --abort.*theirs\.txt:1: Ligner/s)
    expect(head(root)).toBe(before)
  })
})

describe.concurrent('commit when the check cannot run', () => {
  it('is refused without gitleaks and succeeds when it is back', async () => {
    const root = createGuarded()
    stage(root, 'notes.txt', 'hello\n')
    rmSync(join(root, '.tools'))
    await refuse(root, ['commit', '-m', 'unchecked'], NOT_CHECKED)
    link(root, '.tools')
    await succeed(root, 'commit', '-qm', 'checked')
  })

  it('is refused when gitleaks crashes', async () => {
    const root = createGuarded()
    stage(root, 'notes.txt', 'hello\n')
    write(root, '.gitleaks.toml', 'this is not = [ toml\n')
    await refuse(root, ['commit', '-m', 'unchecked'], NOT_CHECKED)
    cpSync(join(repo, '.gitleaks.toml'), join(root, '.gitleaks.toml'))
    await succeed(root, 'commit', '-qm', 'checked')
  })

  it('says in Danish when its own code cannot be loaded', async () => {
    const root = createGuarded()
    stage(root, 'notes.txt', 'hello\n')
    const library = readFileSync(join(root, 'scripts/lib/tools.mjs'), 'utf8')
    write(root, 'scripts/lib/tools.mjs', 'this is not code {\n')
    await refuse(root, ['commit', '-m', 'unchecked'], NOT_CHECKED)
    write(root, 'scripts/lib/tools.mjs', library)
    await succeed(root, 'commit', '-qm', 'checked')
  })

  it('finds node in the usual places with a short PATH, and refuses without it', async () => {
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

    await refuse(root, ['commit', '-m', 'no node'], /Node blev ikke fundet/, short)
    symlinkSync(process.execPath, join(home, '.local', 'bin', 'node'))
    const done = await attempt(root, ['commit', '-m', 'node'], short)
    expect(done.status, done.output).toBe(0)
  })

  it('has hooks that Git can run', () => {
    // Git only hints and carries on when a hook is not executable.
    const listed = git(
      repo,
      'ls-files',
      '-s',
      '.githooks/pre-commit',
      '.githooks/pre-merge-commit',
      '.githooks/pre-push',
    )
    expect(listed.match(/^100755 /gm)).toHaveLength(3)
  })
})

describe.concurrent('commit in other places', () => {
  it('works from a subfolder', async () => {
    const root = createGuarded()
    stage(root, 'docs/æ ø å/key.txt', privateKey())
    const folder = join(root, 'docs', 'æ ø å')
    await refuse(folder, ['commit', '-m', 'key'], SECRET)
    stage(root, 'docs/æ ø å/key.txt', 'clean\n')
    await succeed(folder, 'commit', '-qm', 'clean')
  })

  it('works in a linked worktree, which has no tools of its own', async () => {
    const root = createGuarded()
    const linked = join(dirname(root), 'Ekstra træ')
    git(root, 'worktree', 'add', '-q', '-b', 'work/linked', linked)
    expect(existsSync(join(linked, '.tools'))).toBe(false)
    stage(linked, 'key.txt', privateKey())
    await refuse(linked, ['commit', '-m', 'key'], SECRET)
    stage(linked, 'key.txt', 'clean\n')
    await succeed(linked, 'commit', '-qm', 'clean')
  })

  async function createConflict() {
    const root = createGuarded()
    stage(root, 'list.txt', 'ours\n')
    await succeed(root, 'commit', '-qm', 'ours')
    git(root, 'switch', '-qc', 'work/theirs', 'main')
    stage(root, 'list.txt', 'theirs\n')
    await succeed(root, 'commit', '-qm', 'theirs')
    git(root, 'switch', '-q', 'work/test')
    return root
  }

  it('works during a rebase, with its detached HEAD', async () => {
    const root = await createConflict()
    expect((await attempt(root, ['rebase', 'work/theirs'])).status).not.toBe(0)
    expect((await attempt(root, ['symbolic-ref', '-q', 'HEAD'])).status).toBe(1)
    stage(root, 'list.txt', 'both\n')
    await succeed(root, 'commit', '-qm', 'resolved')
    await succeed(root, 'rebase', '--continue')
  })

  it('on main tells to abort a merge with conflicts, as Git changes no branch before that', async () => {
    const root = await createConflict()
    git(root, 'switch', '-q', 'main')
    stage(root, 'list.txt', 'main\n')
    git(root, 'commit', '-qm', 'slipped onto main')
    expect((await attempt(root, ['merge', 'work/theirs'])).status).not.toBe(0)
    stage(root, 'list.txt', 'both\n')
    const output = await refuse(root, ['commit', '--no-edit'], /git merge --abort.*aldrig direkte på main/s)
    expect(output.match(/--abort/g)).toHaveLength(1)
    await succeed(root, 'merge', '--abort')
    await succeed(root, 'switch', '-qc', 'work/other')
  })

  it.each([['merge'], ['cherry-pick']])('works to finish a %s on a branch', async (command) => {
    const root = await createConflict()
    expect((await attempt(root, [command, 'work/theirs'])).status).not.toBe(0)
    stage(root, 'list.txt', 'both\n')
    await succeed(root, 'commit', '--no-edit')
  })
})

describe.concurrent('push', () => {
  async function createRemote({ withMain = true } = {}) {
    const root = createGuarded()
    const remote = join(dirname(root), 'fjern.git')
    git(root, 'init', '-q', '--bare', remote)
    git(root, 'remote', 'add', 'origin', remote)
    if (withMain) await succeed(root, 'push', '-q', 'origin', 'main')
    stage(root, 'notes.txt', 'hello\n')
    await succeed(root, 'commit', '-qm', 'work')
    return { root, remote }
  }

  const refs = (remote: string) => git(remote, 'for-each-ref', '--format=%(refname) %(objectname)')
  const MAIN = /Der pushes aldrig til main.*git push -u origin work\/<navn>/s

  it('may create main on a remote that has none, once', async () => {
    const { root, remote } = await createRemote({ withMain: false })
    await succeed(root, 'push', '-q', 'origin', 'main')
    expect(head(remote, 'main')).toBe(head(root, 'main'))
    const before = refs(remote)
    await refuse(root, ['push', 'origin', 'HEAD:main'], MAIN)
    expect(refs(remote)).toBe(before)
  })

  it.each([[['HEAD:main']], [[':main']], [['work/test', 'main']], [['--all']], [['--mirror']]])(
    'refuses git push origin %j and changes nothing',
    async (args) => {
      const { root, remote } = await createRemote()
      // A main of its own that differs from the remote's, so --all and --mirror would move it.
      git(root, 'switch', '-q', 'main')
      stage(root, 'local.txt', 'local\n')
      git(root, 'commit', '-qm', 'slipped onto main')
      git(root, 'switch', '-q', 'work/test')
      const before = refs(remote)
      // --mirror takes no remote name after it in some versions of Git, so the remote comes last.
      await refuse(root, ['push', ...args.filter((arg) => arg.startsWith('--')), 'origin', ...args.filter(isRef)], MAIN)
      expect(refs(remote)).toBe(before)
    },
  )

  const isRef = (arg: string) => !arg.startsWith('--')

  it('refuses to delete a v-tag, but not another tag', async () => {
    const { root, remote } = await createRemote()
    git(root, 'tag', 'v1.0.0')
    git(root, 'tag', 'test-1')
    git(root, 'push', '-q', 'origin', 'v1.0.0', 'test-1')
    const before = refs(remote)
    await refuse(root, ['push', 'origin', ':refs/tags/v1.0.0'], /Udgivelser laves af workflowet på GitHub/)
    expect(refs(remote)).toBe(before)
    await succeed(root, 'push', '-q', 'origin', ':refs/tags/test-1')
  })

  it('allows a branch, and other tags than v-tags', async () => {
    const { root, remote } = await createRemote()
    git(root, 'tag', 'test-1')
    await succeed(root, 'push', '-qu', 'origin', 'work/test', 'test-1')
    expect(head(remote, 'work/test')).toBe(head(root))
  })

  it.each([[['v1.0.0']], [['--tags']]])('refuses %j with a v-tag', async (args) => {
    const { root, remote } = await createRemote()
    git(root, 'tag', '-a', '-m', 'release', 'v1.0.0')
    const before = refs(remote)
    const options = args.filter((arg) => arg.startsWith('--'))
    const names = args.filter((arg) => !arg.startsWith('--'))
    await refuse(root, ['push', ...options, 'origin', ...names], /Udgivelser laves af workflowet på GitHub/)
    expect(refs(remote)).toBe(before)
  })
})
