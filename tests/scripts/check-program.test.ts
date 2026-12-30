import { chmodSync, cpSync, existsSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { byCode } from '../../scripts/lib/files.mjs'
import { checkProgramFingerprint, fingerprint } from '../../scripts/lib/fingerprint.mjs'
import { runCommand } from '../../scripts/lib/run-command.mjs'
import { schedule } from '../../scripts/lib/schedule.mjs'
import { STEPS } from '../../scripts/lib/steps.mjs'
import {
  createCheckedProject,
  createProject,
  firebaseConfig,
  git,
  removeProjects,
  repo,
  run,
  runSteps,
  secretKey,
  webKey,
  write,
} from './project'

afterAll(removeProjects)

const checkModule = (body: string) => `export async function run() { ${body} }\n`

describe.concurrent('the check program', () => {
  it('is green when the check finds nothing', async () => {
    const { status, step } = await runSteps(createCheckedProject(), 'colors')
    expect([status, step.status]).toEqual([0, 'grøn'])
  })

  it('is red when the check finds something, and says where', async () => {
    const root = createCheckedProject({ 'src/components/atoms/a.css': 'i { color: #ff0000 }' })
    const { status, stdout } = await run(root, ['scripts/check.mjs', '--only=colors'])
    expect(status).toBe(1)
    expect(stdout).toContain('src/components/atoms/a.css:1')
    expect(stdout).toContain('Fast farve: #ff0000. Brug en farve fra src/design/tokens.css')
    expect(stdout).toContain('De valgte kontroller er RØDE. Ret: colors.')
  })

  it('does not call the whole check green when only some of it ran', async () => {
    const { stdout } = await run(createCheckedProject(), ['scripts/check.mjs', '--only=colors'])
    expect(stdout).toContain('De valgte kontroller er GRØNNE.')
    expect(stdout).not.toContain('Kontrollen er GRØN')
  })

  it.each([
    ['throws', checkModule('throw new Error("broken")'), 'broken'],
    ['answers with nothing', checkModule(''), 'svarede ikke med en liste over fund'],
    ['cannot be loaded', 'this is not JavaScript', 'gik i stykker'],
    ['is missing', undefined, 'gik i stykker'],
  ])('reports red when a check crashes: it %s', async (_, code, message) => {
    const root = createCheckedProject()
    if (code) write(root, 'scripts/checks/colors.mjs', code)
    else rmSync(join(root, 'scripts', 'checks', 'colors.mjs'))
    const { status, step, messages } = await runSteps(root, 'colors')
    expect([status, step.status]).toEqual([1, 'rød'])
    expect(messages).toContain(message)
  })

  it.each([
    ['ends the program', 'process.exit(0)'],
    ['never answers', 'await new Promise(() => {})'],
  ])('is not green when a check %s', async (_, body) => {
    const root = createCheckedProject()
    write(root, 'scripts/checks/colors.mjs', checkModule(body))
    const { status, stdout } = await run(root, ['scripts/check.mjs', '--only=colors'])
    expect(stdout).not.toContain('GRØN')
    expect(status).not.toBe(0)
  })

  it.each([
    ['--only='],
    ['--only=nope'],
    ['--only=colors,nope'],
    ['--quick', '--only=colors'],
    ['--quick', '--all'],
    ['--part='],
    ['--part=nope'],
    ['--part=toString'],
    ['--only=colors', '--part=app'],
    ['--fast'],
  ])('is red for %s %s', async (...args) => {
    const { status, stderr } = await run(createCheckedProject(), ['scripts/check.mjs', ...args])
    expect(status).toBe(1)
    expect(stderr).toMatch(/Ukendt (kontrol|valg|del)/)
  })

  it('does not start a step when the one before it is red', async () => {
    const root = createCheckedProject({ 'dist/index.html': '<html></html>' })
    const { status, report, messages } = await runSteps(root, 'build-output')
    expect(status).toBe(1)
    expect(report.steps.map((step) => step.name)).toEqual(['build', 'build-output'])
    expect(messages).toContain('fordi "build" er rød')
  })
})

describe.concurrent('parts and budgets', () => {
  /** Three quick steps in place of the real ones, which take minutes. */
  function createWithSteps() {
    const root = createCheckedProject()
    const steps = ['a', 'scripts', 'b'].map((name) => `{ name: '${name}', quick: true, run: () => ({ findings: [] }) }`)
    const parts = "export const PARTS = { app: ['a', 'b'], 'check-program': ['scripts'] }"
    write(root, 'scripts/lib/parts.mjs', `${parts}\n`)
    write(root, 'scripts/lib/steps.mjs', `export const STEPS = [${steps.join()}]\n`)
    const check = async (args: string[], env: Record<string, string> = {}) => {
      const { status, stdout } = await run(root, ['scripts/check.mjs', ...args], env)
      const ran = Array.from(stdout.matchAll(/\[(\w+)\]: grøn/g), ([, name]) => name)
      return { status, ran, stdout, budget: /Budget for .*/.exec(stdout)?.[0] }
    }
    return { root, check }
  }

  it.each([
    [[], 'Budget for den almindelige kontrol: 90 s.'],
    [['--quick'], 'Budget for den hurtige kontrol: 10 s.'],
    [['--all'], 'Budget for alle eller udvalgte kontroller: 180 s.'],
    [['--only=scripts'], 'Budget for alle eller udvalgte kontroller: 180 s.'],
  ])('says which budget applies for %j', async (args, budget) => {
    expect(await createWithSteps().check(args)).toMatchObject({ status: 0, budget })
  })

  it('goes past a part it does not know only when an earlier release is put back', async () => {
    const { check } = createWithSteps()
    expect((await check(['--all', '--part=new'])).status).toBe(1)
    expect(await check(['--all', '--part=new'], { ROLLBACK: 'true' })).toMatchObject({ status: 0, ran: [] })
  })

  it('can be split in two that cover everything, and neither counts as the whole check', async () => {
    const { root, check } = createWithSteps()
    const one = await check(['--all', '--part=check-program'])
    const rest = await check(['--all', '--part=app'])
    expect([one.status, one.ran, rest.status, rest.ran]).toEqual([0, ['scripts'], 0, ['a', 'b']])
    expect(rest.stdout).toContain('De valgte kontroller er GRØNNE.')
    expect(existsSync(join(root, '.cache', 'check-full.json'))).toBe(false)
  })
})

describe.concurrent('folders that a later plan creates', () => {
  it('are not relevant yet while they are on the list and missing', async () => {
    const { status, step } = await runSteps(createCheckedProject(), 'actionlint')
    expect([status, step.status]).toEqual([0, 'ikke relevant endnu'])
  })

  it('are red when they exist and are still on the list', async () => {
    const root = createCheckedProject({ '.github/workflows/checks.yml': 'on: push' })
    const { status, messages } = await runSteps(root, 'actionlint')
    expect(status).toBe(1)
    expect(messages).toContain('Fjern den fra listen NOT_CREATED_YET')
  })

  it.each(['tests/rules', 'tests/security', 'tests/emulator'])(
    'are red when only %s exists, which runs in the same step as the other tests',
    async (folder) => {
      const root = createCheckedProject({ 'src/data/a.ts': '', [`${folder}/account.test.ts`]: '' })
      const { status, messages } = await runSteps(root, 'tests')
      expect(status).toBe(1)
      expect(messages).toContain(`${folder}/ findes nu`)
    },
  )

  it('are red when they are missing after being removed from the list', async () => {
    const { status, messages } = await runSteps(createCheckedProject({}, []), 'actionlint')
    expect(status).toBe(1)
    expect(messages).toContain('Mappen mangler')
  })
})

describe.concurrent('the pinned tools', () => {
  const fakeKey = () => `const token = '${secretKey()}'\n`

  // gitleaks on its own passes over these, by their name or by how they begin.
  it('gitleaks-files reads files that look like archives or binaries, and refuses real archives', async () => {
    const skipped = ['src/x.browser.ts', 'styles/x.brand.css', 'backup.zip.json', 'nul.dat', 'report.txt']
    const content = (file: string, text: string) => {
      if (file === 'nul.dat') return `\0\0\n${text}`
      return file === 'report.txt' ? `%PDF-1.7\n${text}` : text
    }
    const files = (text: string) => Object.fromEntries(skipped.map((file) => [file, content(file, text)]))
    const root = createCheckedProject({ ...files(fakeKey()), 'backup.zip': 'x' })
    const { status, step } = await runSteps(root, 'gitleaks-files')
    expect(status).toBe(1)
    const found = step.findings.map(({ file }) => file)
    expect(new Set(found)).toEqual(new Set([...skipped, 'backup.zip']))
    expect(found).toHaveLength(skipped.length + 1)
    expect(step.findings.find(({ file }) => file === 'report.txt')?.line).toBe(2)

    expect((await runSteps(createCheckedProject(files('clean\n')), 'gitleaks-files')).status).toBe(0)
  })

  it('finds a key in a file, also with a comment that asks to allow it', async () => {
    const allow = ['gitleaks', 'allow'].join(':')
    const root = createCheckedProject({ 'src/a b.ts': fakeKey().replaceAll('\n', ` // ${allow}\n`) })
    const { status, step } = await runSteps(root, 'gitleaks-files')
    expect(status).toBe(1)
    expect(step.findings).toMatchObject([{ file: 'src/a b.ts', line: 1 }])
  })

  it('finds a key that was committed and deleted again', async () => {
    const root = createCheckedProject({ 'src/a.ts': fakeKey() })
    const commit = () => {
      git(root, 'add', '.')
      git(root, 'commit', '-q', '-m', 'test')
    }
    commit()
    write(root, 'src/a.ts', '')
    commit()
    expect((await runSteps(root, 'gitleaks-files')).status).toBe(0)
    const { status, messages } = await runSteps(root, 'gitleaks-history')
    expect(status).toBe(1)
    expect(messages).toMatch(/Ligner en hemmelig nøgle .* i commit/)
  })

  it('accepts the web key for Firebase in its own file only, and no other key there', async () => {
    const root = createCheckedProject({
      'src/data/firebaseConfig.ts': `${firebaseConfig()}export const ${fakeKey().replace('const ', '')}`,
      'src/data/other.ts': `const apiKey = '${webKey()}'\n`,
      'other/src/data/firebaseConfig.ts': `const apiKey = '${webKey()}'\n`,
    })
    git(root, 'add', '.')
    git(root, 'commit', '-q', '-m', 'test')
    const places = ['other/src/data/firebaseConfig.ts:1', 'src/data/firebaseConfig.ts:7', 'src/data/other.ts:1']
    for (const step of ['gitleaks-files', 'gitleaks-history']) {
      const { findings } = (await runSteps(root, step)).step
      expect([step, findings.map(({ file, line }) => `${file}:${line}`).toSorted(byCode)]).toEqual([step, places])
    }
  })

  it('refuses a file that hides keys', async () => {
    const root = createCheckedProject({ '.gitleaksignore': '' })
    expect((await runSteps(root, 'gitleaks-files')).status).toBe(1)
  })

  it.each(['gitleaks-files', 'gitleaks-history', 'osv-scanner'])(
    'is red when the tool for %s is missing',
    async (name) => {
      const root = createCheckedProject()
      rmSync(join(root, '.tools'))
      const { status, messages } = await runSteps(root, name)
      expect(status).toBe(1)
      expect(messages).toMatch(/Værktøjet \S+ mangler.*npm run setup/)
    },
  )

  /** Stands in for osv-scanner and gives a fixed answer, where ROOT is the folder of the project. */
  function createWithAnswer(exitCode: number, answer: unknown) {
    const root = createCheckedProject()
    const { version, platforms } = (
      JSON.parse(readFileSync(join(repo, 'scripts', 'tools.json'), 'utf8')) as Record<
        string,
        { version: string; platforms: Record<string, { bin: string; sha256: string }> }
      >
    )['osv-scanner'] ?? { version: '', platforms: {} }
    const tool = platforms[`${process.platform}-${process.arch}`]
    if (!version || !tool) throw new Error('osv-scanner is not in tools.json for this machine')
    rmSync(join(root, '.tools'))
    write(root, '.tools/osv-scanner/.sha256', tool.sha256)
    write(root, 'answer.json', JSON.stringify(answer).replaceAll('ROOT', root))
    write(root, `.tools/osv-scanner/${tool.bin}`, `#!/bin/sh\ncat answer.json\nexit ${exitCode}\n`)
    chmodSync(join(root, '.tools', 'osv-scanner', tool.bin), 0o755)
    return root
  }

  const hole = (score: string, severity?: string) => ({
    results: [
      {
        source: { path: 'ROOT/scripts/firebase-tools/package-lock.json', type: 'lockfile' },
        packages: [
          {
            package: { name: 'left', version: '1.0.0' },
            groups: [{ ids: ['GHSA-1'], max_severity: score }],
            vulnerabilities: [{ id: 'GHSA-1', database_specific: severity ? { severity } : undefined }],
          },
        ],
      },
    ],
  })

  it.each([
    ['critical', '9.8', 'CRITICAL'],
    ['high', '7.0', 'HIGH'],
    ['high by its label only', '', 'HIGH'],
    ['high by its score only', '7.0', undefined],
    ['of unknown severity', '', undefined],
  ])('is red for a security hole that is %s', async (_, score, severity) => {
    const { status, messages, step } = await runSteps(createWithAnswer(1, hole(score, severity)), 'osv-scanner')
    expect(status).toBe(1)
    expect(messages).toContain('left 1.0.0: kendt sikkerhedshul GHSA-1')
    expect(step.findings.map(({ file }) => file)).toEqual(['scripts/firebase-tools/package-lock.json'])
  })

  it('tells about a serious hole without stopping a rollback', async () => {
    const root = createWithAnswer(1, hole('9.8', 'CRITICAL'))
    const { status, step } = await runSteps(root, 'osv-scanner', { ROLLBACK: 'true' })
    expect(status).toBe(0)
    expect(step.notes.join()).toContain('Stopper ikke en tilbagerulning: left 1.0.0: kendt sikkerhedshul GHSA-1')
  })

  it.each([
    ['6.9', 'MODERATE'],
    ['3.1', 'LOW'],
    ['', 'MODERATE'],
  ])('only mentions a hole with score "%s" and label %s', async (score, severity) => {
    const { status, step } = await runSteps(createWithAnswer(1, hole(score, severity)), 'osv-scanner')
    expect(status).toBe(0)
    expect(step.notes).toHaveLength(1)
  })

  it.each([
    ['cannot be reached', 127, {}, 'Tjek internetforbindelsen'],
    ['found no packages', 128, {}, 'Tjek internetforbindelsen'],
    ['reports holes without naming them', 1, { results: [] }, 'viste ingen'],
  ])('is red when the list of security holes %s', async (_, exitCode, answer, message) => {
    const { status, messages } = await runSteps(createWithAnswer(exitCode, answer), 'osv-scanner')
    expect(status).toBe(1)
    expect(messages).toContain(message)
  })

  const workflow = (step: string) =>
    `name: test\non: push\npermissions: {}\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - ${step}\n`
  const good = workflow('run: echo hello')

  it.each([
    ['actionlint', workflow('runs: echo hello')],
    ['zizmor', workflow(['run: echo ', '{{ github.event.head_commit.message }}'].join('$'))],
    ['zizmor', 'on: [push\n'],
  ])('%s rejects a bad workflow and accepts a good one', async (name, bad) => {
    const root = createCheckedProject({ '.github/workflows/a.yml': bad }, [])
    expect((await runSteps(root, name)).status).toBe(1)
    write(root, '.github/workflows/a.yml', good)
    expect((await runSteps(root, name)).messages).toBe('')
  })

  it('npm-ci rejects a lock file that does not fit package.json', async () => {
    const lock = { name: 'a', version: '1.0.0', lockfileVersion: 3, packages: { '': { name: 'a', version: '1.0.0' } } }
    const manifest = { name: 'a', version: '1.0.0' }
    const root = createCheckedProject({
      'package.json': JSON.stringify(manifest),
      'package-lock.json': JSON.stringify(lock),
    })
    rmSync(join(root, 'node_modules'))
    expect((await runSteps(root, 'npm-ci')).messages).toBe('')
    write(root, 'package.json', JSON.stringify({ ...manifest, dependencies: { vue: '3.5.48' } }))
    expect((await runSteps(root, 'npm-ci')).status).toBe(1)
  })
})

// Each tool looks for its settings itself, and would rather take these than the protected ones.
describe.concurrent('a second settings file', () => {
  const right = "throw new Error('the right settings')\n"

  it.each([
    [
      'eslint',
      'no-var',
      {
        'eslint.config.js': "export default [{ files: ['src/**'], rules: { 'no-var': 'error' } }]\n",
        'src/eslint.config.js': 'export default [{}]\n',
        'src/a.js': 'var a = 1\n',
      },
    ],
    ['build', 'the right settings', { 'vite.config.ts': right, 'vite.config.js': 'export default {}\n' }],
    [
      'format',
      'src/a.js',
      { '.prettierrc.json': '{ "semi": false }\n', 'src/.prettierrc': '{ "semi": true }\n', 'src/a.js': 'a();\n' },
    ],
  ])('is not used by the step %s', async (name, expected, files) => {
    const root = createCheckedProject({ 'index.html': '<!doctype html>', ...files })
    const { step } = await runSteps(root, name)
    expect(JSON.stringify(step.findings)).toContain(expected)
  })
})

describe.concurrent('running tests', () => {
  const config = `export default { test: { projects: [
    { test: { name: 'unit', include: ['tests/*.test.js'] } },
    { test: { name: 'components', include: ['tests/components/**'] } },
    { test: { name: 'scripts', include: ['tests/scripts/**'] } },
    { test: { name: 'emulator', include: ['tests/{rules,security,emulator}/**'] } },
  ], coverage: { include: ['src/data/**'], reporter: ['text-summary'], thresholds: { lines: 80 } } } }\n`
  const passing = "import { expect, it } from 'vitest'\nit('works', () => { expect(1).toBe(1) })\n"

  function createTested(test: string) {
    const root = createCheckedProject({ 'vitest.config.ts': config, 'src/data/a.js': '', 'tests/a.test.js': test })
    git(root, 'add', '.')
    git(root, 'commit', '-q', '-m', 'test')
    return root
  }

  async function runTests(root: string) {
    const { status, stdout } = await run(root, ['scripts/check.mjs', '--quick', '--only=tests'])
    return { status, stdout }
  }

  it('runs everything on main and lists the slowest', async () => {
    const { status, stdout } = await runTests(createTested(passing))
    expect(status).toBe(0)
    expect(stdout).toContain('fordi du står på main')
    expect(stdout).toMatch(/Langsomste tests:\n.*works \(tests\/a\.test\.js\)/)
  })

  it('runs only what a change can affect on main too, as soon as something is changed there', async () => {
    const root = createTested(passing)
    write(root, 'tests/b.test.js', passing.replace('works', 'is new'))
    const added = await runTests(root)
    expect(added.stdout).toContain('Kun tests, som ændringerne')
    expect(added.stdout).toContain('is new (tests/b.test.js)')
    expect(added.stdout).not.toContain('works (tests/a.test.js)')

    git(root, 'add', '.')
    git(root, 'commit', '-q', '-m', 'test')
    write(root, 'tests/a.test.js', `${passing}\n`)
    git(root, 'add', '.')
    const staged = await runTests(root)
    expect(staged.stdout).toContain('works (tests/a.test.js)')
    expect(staged.stdout).not.toContain('is new (tests/b.test.js)')
  })

  it('runs everything when there is no main, and does not claim to know what has changed', async () => {
    const root = createTested(passing)
    git(root, 'branch', '-m', 'main', 'work/other')
    const { stdout } = await runTests(root)
    expect(stdout).toContain('fordi branchen main ikke findes her')
    expect(stdout).toContain('Er det ændret: Kør den fulde kontrol: npm run check')
    expect(stdout).not.toContain('Kontrolprogrammet eller dets indstillinger er ændret')
  })

  /** The emulators themselves are tried in dev.test.ts. The real check may be using them right now. */
  const standIn = `import { spawnSync } from 'node:child_process'
    const [only, , file, ...args] = process.argv.slice(2)
    const env = { ...process.env, EMULATORS: only }
    process.exit(spawnSync(file, args, { stdio: 'inherit', env }).status)\n`

  it('runs the tests with emulators together with the others, so their coverage counts', async () => {
    const root = createCheckedProject(
      {
        'vitest.config.ts': config,
        'src/data/a.js': `export function save() {\n${"  console.log('saved')\n".repeat(9)}}\n`,
        'tests/a.test.js': passing,
      },
      ['src/logic', 'tests/security', 'tests/emulator'],
    )
    write(root, 'scripts/with-emulators.mjs', standIn)
    const covering = `import { expect, it } from 'vitest'
      import { save } from '../../src/data/a.js'
      it('saves', () => { save(); expect(process.env.EMULATORS).toBe('--only=auth,firestore') })\n`
    write(root, 'tests/rules/a.test.js', covering)
    expect((await runSteps(root, 'tests')).messages).toBe('')
    expect((await runTests(root)).stdout).not.toContain('saves')

    write(root, 'tests/rules/a.test.js', passing)
    expect((await runSteps(root, 'tests')).messages).toContain('lav dækning')

    // The unit tests must not hide that the others are gone.
    write(root, 'tests/a.test.js', covering.replace('../../src', '../src').replace(/expect\(process.*'\)/, ''))
    rmSync(join(root, 'tests', 'rules', 'a.test.js'))
    write(root, 'tests/rules/helper.txt', '')
    expect((await runSteps(root, 'tests')).messages).toContain('ikke kørt nogen tests i mappen')
  })

  it('leaves the tests of the check program to the full check, and says so when it changed', async () => {
    const root = createTested(passing)
    const failing = passing.replace('toBe(1)', 'toBe(2)')
    const note = 'Kør den fulde kontrol: npm run check'
    expect((await runTests(root)).stdout).not.toContain(note)

    write(root, 'tests/scripts/new.test.js', failing)
    const quick = await runTests(root)
    expect(quick.status).toBe(0)
    expect(quick.stdout).toContain(note)
    expect((await runSteps(root, 'tests')).status).toBe(0)
    const { messages } = await runSteps(root, 'scripts')
    expect(messages).toContain('Testen "works" fejler.')

    rmSync(join(root, 'tests', 'scripts'), { recursive: true })
    git(root, 'checkout', '-q', '-b', 'work/other')
    write(root, 'eslint/rule.js', '')
    git(root, 'add', '.')
    git(root, 'commit', '-q', '-m', 'test')
    expect((await runTests(root)).stdout).toContain(note)
  })

  it('runs only what a change can affect on a branch, also before it is committed', async () => {
    const root = createTested(passing)
    git(root, 'checkout', '-q', '-b', 'work/other')
    git(root, 'commit', '-q', '--allow-empty', '-m', 'test')
    const untouched = await runTests(root)
    expect(untouched.status).toBe(0)
    expect(untouched.stdout).not.toContain('Langsomste tests')
    write(root, 'tests/b.test.js', passing.replace('toBe(1)', 'toBe(2)'))
    const changed = await runTests(root)
    expect(changed.status).toBe(1)
    expect(changed.stdout).toContain('Testen "works" fejler.')
  })

  it.each([
    ['fails', passing.replace('toBe(1)', 'toBe(2)'), 'Testen "works" fejler.'],
    [
      'is skipped while running',
      "import { it } from 'vitest'\nit('works', (context) => { context.skip() })\n",
      'blev ikke kørt',
    ],
    ['cannot be loaded', "import './nowhere'\n", 'Testfilen kunne ikke køre'],
    ['holds no tests', '', 'Testfilen kunne ikke køre'],
  ])('is red when a test file %s', async (_, test, message) => {
    const { status, stdout } = await runTests(createTested(test))
    expect(status).toBe(1)
    expect(stdout).toContain(message)
  })
})

describe.concurrent('what a red test says', () => {
  const config = "export default { test: { projects: [{ test: { name: 'unit', include: ['tests/*.test.js'] } }] } }\n"
  const page = `<form>\n${'  <div class="field"><label>Titel</label></div>\n'.repeat(300)}</form>`

  async function outputOf(files: Record<string, string>) {
    const root = createCheckedProject({ 'vitest.config.ts': config, 'src/data/a.js': '', ...files })
    const { stdout } = await run(root, ['scripts/check.mjs', '--quick', '--only=tests'])
    const saved = join(root, '.cache', 'red-tests.txt')
    return { root, stdout, saved: existsSync(saved) ? readFileSync(saved, 'utf8') : '' }
  }

  it('is short, says where, and leaves the page out, which is in a file', async () => {
    const { root, stdout, saved } = await outputOf({
      'tests/a.test.js': `import { it } from 'vitest'
        import { mount } from '@vue/test-utils/nowhere'\n`,
      'tests/b.test.js': `import { expect, it } from 'vitest'
        const page = ${JSON.stringify(page)}
        it('finds', () => { throw new Error('Unable to get [id=""] within: ' + page) })
        it('compares', () => { expect(page.replaceAll('\\n', '')).toBe('') })
        it('is long', () => { throw new Error('a line\\n'.repeat(500)) })\n`,
    })
    expect(stdout).toContain('Unable to get [id=""] within: (siden er udeladt)')
    expect(stdout).not.toContain('</label></div>')
    expect(stdout.match(/tests\/b\.test\.js:\d+:\d+/g)).toHaveLength(3)
    expect(stdout).not.toContain(root)
    expect(stdout).not.toMatch(/at .*(node_modules|node:|<anonymous>)/)
    expect(stdout).toContain('Testfilen kunne ikke køre')
    expect(Math.max(...stdout.split('\n').map((line) => line.length))).toBeLessThan(220)
    const blocks = stdout.split('fejler.').slice(1)
    expect(Math.max(...blocks.map((block) => block.split('    tests/')[0]?.split('\n').length ?? 0))).toBeLessThan(18)
    expect(stdout).toContain('Hele teksten: .cache/red-tests.txt')
    expect(saved).toContain(page)
    expect(saved).toContain('node_modules')
  })

  it('is under 2 kB for one error', async () => {
    const { stdout } = await outputOf({
      'tests/a.test.js': `import { it } from 'vitest'
        it('finds', () => { throw new Error('Unable to get [id=""] within: ' + ${JSON.stringify(page)}) })\n`,
    })
    expect(stdout).toContain('Testen "finds" fejler.')
    expect(Buffer.byteLength(stdout)).toBeLessThan(2000)
  })

  it('explains the first few, and only names the rest', async () => {
    const { stdout, saved } = await outputOf({
      'tests/a.test.js': `import { it } from 'vitest'
        it.each([1, 2, 3, 4, 5, 6, 7, 8])('number %i', (n) => { throw new Error('broken ' + n) })\n`,
    })
    expect(stdout.match(/at .*tests\/a\.test\.js/g)).toHaveLength(5)
    expect(stdout).toContain('Testen "number 8" fejler. Error: broken 8')
    expect(saved).toContain('broken 8')
  })

  it('goes away with the file when the tests are green again', async () => {
    const { root, saved } = await outputOf({ 'tests/a.test.js': '' })
    expect(saved).not.toBe('')
    write(root, 'tests/a.test.js', "import { it } from 'vitest'\nit('works', () => {})\n")
    expect((await runSteps(root, 'tests')).status).toBe(0)
    expect(existsSync(join(root, '.cache', 'red-tests.txt'))).toBe(false)
  })
})

describe.concurrent('the tests of the check program', () => {
  const passing = "import { it } from 'vitest'\nit('works', () => {})\n"
  const failing = "import { it } from 'vitest'\nit('works', () => { throw new Error() })\n"

  /** Only this step, so the whole check can run in no time. */
  function createWithScripts() {
    const root = createCheckedProject({
      'vitest.config.ts':
        "export default { test: { projects: [{ test: { name: 'scripts', include: ['tests/scripts/**'] } }] } }\n",
      'src/a.ts': '',
      'tests/scripts/a.test.js': passing,
    })
    const step = "{ name: 'scripts', label: 'Scripts', run: scripts }"
    write(root, 'scripts/lib/steps.mjs', `import { scripts } from './code-steps.mjs'\nexport const STEPS = [${step}]\n`)
    const check = async (...args: string[]) => {
      const { status, stdout } = await run(root, ['scripts/check.mjs', ...args, '--json'])
      const { steps } = JSON.parse(stdout) as { steps: { status: string; notes: string[] }[] }
      return { status, step: steps[0]?.status, notes: steps[0]?.notes.join('') }
    }
    const proof = () => JSON.parse(readFileSync(join(root, '.cache', 'check-full.json'), 'utf8')) as object
    return { root, check, proof }
  }

  it('are skipped, with the reason, when only the app has changed, and always run with --all', async () => {
    const { root, check, proof } = createWithScripts()
    expect(await check()).toMatchObject({ status: 0, step: 'grøn' })
    expect(proof()).toMatchObject({ skipped: [] })
    write(root, 'src/a.ts', 'changed')
    expect(await check()).toEqual({
      status: 0,
      step: 'sprunget over',
      notes: expect.stringMatching(/ikke ændret, siden.*grønne \d.*npm run check -- --all/) as string,
    })
    expect(proof()).toMatchObject({ skipped: ['scripts'] })
    expect((await check('--all')).step).toBe('grøn')
    expect(proof()).toMatchObject({ skipped: [] })
    expect((await check('--only=scripts')).step).toBe('grøn')
  })

  it('run again after a red run, also when the change that made them red is taken back', async () => {
    const { root, check } = createWithScripts()
    expect((await check()).step).toBe('grøn')
    write(root, 'tests/scripts/a.test.js', failing)
    expect(await check()).toMatchObject({ status: 1, step: 'rød' })
    expect(await check()).toMatchObject({ status: 1, step: 'rød' })
    write(root, 'tests/scripts/a.test.js', passing)
    expect((await check()).step).toBe('grøn')
    expect((await check()).step).toBe('sprunget over')
  })

  it('run again when the proof is broken', async () => {
    const { root, check } = createWithScripts()
    expect((await check()).step).toBe('grøn')
    write(root, '.cache/scripts.json', '{ "finger')
    expect((await check()).step).toBe('grøn')
  })

  it('run again after a change in anything but the app, its tests and documents', async () => {
    const inputs = [
      'scripts/lib/a.mjs',
      'eslint/a.js',
      'tests/scripts/a.test.ts',
      'tests/fixtures/violations/docs/a.md',
      'tests/no-emulators.ts',
      'tests/browser/fixtures.ts',
      'tests/unknown/a.test.ts',
      'vitest.config.ts',
      'tsconfig.json',
      'package.json',
      'package-lock.json',
      'firebase.json',
      'firebase.test.json',
      'firestore.rules',
      '.githooks/pre-commit',
      '.claude/launch.json',
      '.gitleaks.toml',
      '.npmrc',
      '.node-version',
      'a folder nobody has thought of/a.txt',
      'node_modules/.package-lock.json',
      '.tools/gitleaks/.sha256',
      '.env.local',
    ]
    const others = ['src/a.ts', 'src/data/a.ts', 'public/a.txt', 'docs/a.md', 'README.md', 'index.html']
    others.push('tests/data/a.test.ts', 'tests/browser/a.spec.ts', 'tests/emulator/a.test.ts')
    const files = Object.fromEntries([...inputs, ...others].map((file) => [file, 'a']))
    const root = createProject({ '.gitignore': '.env*\nnode_modules/\n.tools/\n', ...files })
    git(root, 'add', '.')
    let last = await checkProgramFingerprint(root)
    const isChanged = async () => {
      const before = last
      last = await checkProgramFingerprint(root)
      return before !== last
    }
    for (const file of inputs) {
      write(root, file, 'b')
      expect([file, await isChanged()]).toEqual([file, true])
    }
    write(root, '.gitignore', '.env*\nnode_modules/\n.tools/\n.cache/\n')
    expect(await isChanged()).toBe(true)
    // Git skips a hook that is not executable.
    chmodSync(join(root, '.githooks', 'pre-commit'), 0o755)
    expect(await isChanged()).toBe(true)
    git(root, 'update-index', '--chmod=+x', '.githooks/pre-commit')
    expect(await isChanged()).toBe(true)
    for (const file of others) {
      write(root, file, 'b')
      expect([file, await isChanged()]).toEqual([file, false])
    }
  })
})

describe('the step format', () => {
  it('is red for a file that Prettier would change or cannot read, and leaves copies of books alone', async () => {
    const root = createCheckedProject({ 'src/a.ts': 'const a = 1\n', 'tests/fixtures/copy/a.json': '{"a":   1}' })
    cpSync(join(repo, '.prettierrc.json'), join(root, '.prettierrc.json'))
    // The copy of scripts/ has another list in it, written on one line.
    write(root, '.prettierignore', `${readFileSync(join(repo, '.prettierignore'), 'utf8')}\nscripts/\n`)
    expect((await runSteps(root, 'format')).messages).toBe('')
    write(root, 'src/a.ts', 'const a   = 1\n')
    const { status, step } = await runSteps(root, 'format')
    expect([status, step.findings]).toEqual([
      1,
      [{ file: 'src/a.ts', message: expect.stringContaining('npx prettier --write src/a.ts') as string }],
    ])
    write(root, 'src/a.ts', 'const = {\n')
    expect((await runSteps(root, 'format')).messages).toContain('Prettier kunne ikke køre')
  })
})

describe('the step browser', () => {
  const twoSteps = (outcome: string) => `const step = (findings) => async () => ({ findings })
    export const STEPS = [
      { name: 'tests', label: 'Tests', run: step(${outcome}) },
      { name: 'browser', label: 'Browser', after: ['tests'], run: step([]) },
    ]\n`

  it('runs alone when it is asked for alone, and otherwise not after red tests', async () => {
    const root = createCheckedProject()
    write(root, 'scripts/lib/steps.mjs', twoSteps("[{ message: 'red' }]"))
    const alone = await runSteps(root, 'browser')
    expect([alone.status, alone.report.steps.map(({ name }) => name)]).toEqual([0, ['browser']])
    const both = await runSteps(root, 'tests,browser')
    expect(both.report.steps.map(({ status }) => status)).toEqual(['rød', 'rød'])
    expect(both.messages).toContain('fordi "tests" er rød')
  })

  it('has that order in the project', () => {
    expect(STEPS.find(({ name }) => name === 'browser')).toMatchObject({ after: ['tests'] })
  })

  it('serves a build of its own, made for the emulators, and leaves the one for users alone', async () => {
    const root = createCheckedProject(
      {
        '.gitignore': 'node_modules\n.tools\n.cache/\ndist*/\n',
        'index.html': '<script type="module" src="/src/main.js"></script>',
        'src/main.js': "document.title = import.meta.env.MODE === 'e2e' ? 'for tests' : 'for users'\n",
        'dist/index.html': 'for users',
        'vite.config.ts': 'export default {}',
        'tests/browser/a.spec.ts': '',
      },
      [],
    )
    // Stands in for the emulators and for the browser, and looks at the folder that would be served.
    write(
      root,
      'scripts/with-emulators.mjs',
      `import { readFileSync, readdirSync } from 'node:fs'
      const folder = JSON.parse(readFileSync('firebase.test.json', 'utf8')).hosting.public
      const [script] = readdirSync(folder + '/assets')
      const served = readFileSync(folder + '/assets/' + script, 'utf8')
      const asked = process.argv.slice(2).join(' ')
      console.error([folder, served.includes('for tests'), served.includes('for users'), asked].join(' | '))
      process.exit(1)\n`,
    )
    for (const file of ['firebase.json', 'firebase.test.json']) cpSync(join(repo, file), join(root, file))
    const steps = "[{ name: 'browser', label: 'Browser', folders: ['tests/browser'], run: browser }]"
    write(root, 'scripts/lib/steps.mjs', `import { browser } from './code-steps.mjs'\nexport const STEPS = ${steps}\n`)
    const { messages } = await runSteps(root, 'browser')
    expect(messages).toMatch(
      /dist-e2e \| true \| false \| --only=auth,firestore,hosting -- .*cli\.js test --config=playwright\.config\.ts /,
    )
    expect(readFileSync(join(root, 'dist', 'index.html'), 'utf8')).toBe('for users')

    const real = readFileSync(join(root, 'firebase.json'), 'utf8')
    write(root, 'firebase.json', real.replaceAll("img-src 'self'", "img-src 'none'"))
    const { step } = await runSteps(root, 'browser')
    expect(step.findings).toEqual([
      {
        file: 'firebase.test.json',
        message: 'Filen passer ikke med firebase.json. Kør: node scripts/make-test-hosting.mjs',
      },
    ])
  })
})

describe('runCommand', () => {
  interface Result {
    ok: boolean
    code: number | null
    problem?: string
    stdout: string
  }
  const node = (code: string, options = {}): Promise<Result> => runCommand(process.execPath, ['-e', code], options)

  it('is only ok for exit code 0', async () => {
    expect(await node('')).toMatchObject({ ok: true, code: 0 })
    expect(await node('process.exit(3)')).toMatchObject({ ok: false, code: 3 })
  })

  it('is not ok when the program is killed', async () => {
    expect(await node('process.kill(process.pid, "SIGTERM")')).toMatchObject({ ok: false, code: null })
  })

  it('is not ok when the program does not exist', async () => {
    const result = await runCommand('/no/such/program', [])
    expect(result).toMatchObject({ ok: false, problem: 'Programmet findes ikke: /no/such/program' })
  })

  it('stops a program that takes too long, and what it has started', async () => {
    const code = `const child = require('child_process').spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'])
      console.log(child.pid); setInterval(() => {}, 1000)`
    const result = await node(code, { timeout: 500 })
    expect(result).toMatchObject({ ok: false, code: null })
    expect(result.problem).toContain('uden at blive færdig')
    const started = Number(result.stdout)
    expect(started).toBeGreaterThan(0)
    await expect.poll(() => isRunning(started)).toBe(false)
  })

  it('does not read arguments as commands', async () => {
    const result: Result = await runCommand(process.execPath, ['-p', 'process.argv[1]', '$(echo no); echo no'])
    expect(result.stdout).toBe('$(echo no); echo no\n')
  })
})

function isRunning(pid: number) {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

describe('schedule', () => {
  it('keeps within the limit and waits for what a step needs', async () => {
    let used = 0
    let most = 0
    const order: string[] = []
    const steps = [
      { name: 'last', needs: ['heavy'] },
      { name: 'heavy', weight: 9 },
      { name: 'a', weight: 2 },
      { name: 'b', weight: 1 },
      { name: 'c', weight: 1 },
    ]
    await schedule(steps, 3, async ({ name, weight = 1 }: { name: string; weight?: number }) => {
      used += Math.min(weight, 3)
      most = Math.max(most, used)
      await new Promise((done) => {
        setTimeout(done, 5)
      })
      used -= Math.min(weight, 3)
      order.push(name)
    })
    expect(most).toBe(3)
    expect(order).toHaveLength(5)
    expect(order.indexOf('last')).toBeGreaterThan(order.indexOf('heavy'))
  })

  it('starts a step after another only when both are there', async () => {
    const order: string[] = []
    const work = async ({ name, wait = 0 }: { name: string; wait?: number }) => {
      await new Promise((done) => {
        setTimeout(done, wait)
      })
      order.push(name)
    }
    const later = { name: 'later', after: ['earlier'] }
    await schedule([later, { name: 'earlier', wait: 20 }], 3, work)
    await schedule([later], 3, work)
    expect(order).toEqual(['earlier', 'later', 'later'])
  })

  it('refuses a step that needs something unknown', async () => {
    await expect(schedule([{ name: 'a', needs: ['b'] }], 1, () => undefined)).rejects.toThrow('aldrig kommer')
  })
})

describe.concurrent('fingerprint', () => {
  it('changes with everything that can change the result', async () => {
    const root = createProject({ '.gitignore': '.env*\nignored/\nnode_modules/\n.tools/\n', 'a.txt': 'a' })
    const seen = [await fingerprint(root)]
    const step = async (change: () => void) => {
      change()
      const next = await fingerprint(root)
      expect(seen).not.toContain(next)
      expect(await fingerprint(root)).toBe(next)
      seen.push(next)
    }
    await step(() => {
      write(root, 'a.txt', 'b')
    })
    await step(() => {
      write(root, 'ny bøger.txt', '')
    })
    await step(() => {
      git(root, 'mv', '-k', 'a.txt', 'b.txt')
      write(root, 'b.txt', 'b')
      rmSync(join(root, 'a.txt'))
    })
    await step(() => {
      write(root, 'tests/fixtures/violations/x.txt', '')
    })
    await step(() => {
      write(root, '.env.local', 'VITE_A=1')
    })
    await step(() => {
      write(root, 'node_modules/.package-lock.json', '{}')
    })
    await step(() => {
      write(root, '.tools/gitleaks/.sha256', 'abc')
    })
    await step(() => {
      chmodSync(join(root, 'b.txt'), 0o755)
    })
    await step(() => {
      git(root, 'add', 'b.txt')
      git(root, 'commit', '-q', '-m', 'test')
    })
  })

  it('changes when a hidden file appears among the code', async () => {
    const root = createProject({ '.gitignore': 'src/hidden.ts\n' })
    const before = await fingerprint(root)
    write(root, 'src/hidden.ts', '')
    expect(await fingerprint(root)).not.toBe(before)
  })

  it('stays the same for ignored files elsewhere', async () => {
    const root = createProject({ '.gitignore': 'ignored/\n' })
    const before = await fingerprint(root)
    write(root, 'ignored/a.txt', 'a')
    expect(await fingerprint(root)).toBe(before)
  })

  it('is written after a green run of all steps, and removed by a red one', async () => {
    const root = createCheckedProject({ 'a.txt': 'a' })
    // Only quick steps that answer at once. The real ones are tried above.
    const steps = (findings: string) =>
      `export const STEPS = [{ name: 'a', label: 'A', quick: true, run: () => ({ findings: ${findings} }) }]\n`
    const proof = join(root, '.cache', 'check-quick.json')
    write(root, 'scripts/lib/steps.mjs', steps('[]'))
    expect((await run(root, ['scripts/check.mjs', '--quick', '--only=a'])).status).toBe(0)
    expect(existsSync(proof)).toBe(false)
    expect((await run(root, ['scripts/check.mjs', '--quick'])).status).toBe(0)
    const { fingerprint: written } = JSON.parse(readFileSync(proof, 'utf8')) as { fingerprint: string }
    expect(written).toMatch(/^[0-9a-f]{64}$/)

    write(root, 'scripts/lib/steps.mjs', steps("[{ message: 'no' }]"))
    expect((await run(root, ['scripts/check.mjs', '--quick'])).status).toBe(1)
    expect(existsSync(proof)).toBe(false)
  })

  it('is not written when the code changed along the way', async () => {
    const root = createCheckedProject()
    const change = "import { writeFileSync } from 'node:fs'\n"
    const body = "run: () => { writeFileSync('new.txt', ''); return { findings: [] } }"
    write(
      root,
      'scripts/lib/steps.mjs',
      `${change}export const STEPS = [{ name: 'a', label: 'A', quick: true, ${body} }]\n`,
    )
    expect((await run(root, ['scripts/check.mjs', '--quick'])).status).toBe(0)
    expect(existsSync(join(root, '.cache', 'check-quick.json'))).toBe(false)
  })
})
