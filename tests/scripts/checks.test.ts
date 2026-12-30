import { mkdirSync, symlinkSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { run as buildOutput } from '../../scripts/checks/build-output.mjs'
import { run as colors } from '../../scripts/checks/colors.mjs'
import { run as ignoredFiles } from '../../scripts/checks/ignored-files.mjs'
import { run as licenses } from '../../scripts/checks/licenses.mjs'
import { run as noAi } from '../../scripts/checks/no-ai.mjs'
import { run as publicContent } from '../../scripts/checks/public-content.mjs'
import { run as settingsFiles } from '../../scripts/checks/settings-files.mjs'
import { run as suppressions } from '../../scripts/checks/suppressions.mjs'
import { run as testsPolicy } from '../../scripts/checks/tests-policy.mjs'
import { createFromFixture, createOrdinary, createProject, git, removeProjects, repo, write } from './project'

interface Finding {
  file: string
  line?: number
  message: string
}
type Check = (options: { root: string }) => Promise<Finding[]>

afterAll(removeProjects)

/** Every file with a violation must be reported, on the right line, and nothing else. */
function describeFixture(name: string, check: Check, expected: Record<string, number[]>) {
  describe(name, () => {
    it('rejects each violation', async () => {
      const found: Record<string, number[]> = {}
      for (const { file, line = 0 } of await check({ root: createFromFixture(name) })) {
        found[file] = [...(found[file] ?? []), line].sort((a, b) => a - b)
      }
      expect(found).toEqual(expected)
    })

    it('accepts ordinary code', async () => {
      expect(await check({ root: createOrdinary() })).toEqual([])
    })
  })
}

const each = (files: string[], line: number) => Object.fromEntries(files.map((file) => [file, [line]]))

const atom = (name: string) => `src/components/atoms/${name}`

describeFixture('colors', colors, {
  ...each(
    ['AlphaHex', 'Rgba', 'ColorFunction', 'NamedColor'].map((name) => atom(`${name}.vue`)),
    7,
  ),
  ...each(
    ['InlineStyle', 'SvgFill', 'BoundStyle', 'ChosenStyle'].map((name) => atom(`${name}.vue`)),
    2,
  ),
  ...each([atom('colorInScript.ts'), atom('styles.css'), atom('slashes.css')], 1),
  [atom('AfterStar.vue')]: [2, 8],
  [atom('AfterMask.vue')]: [5],
  [atom('GradientEnd.vue')]: [2],
})

describe('settings-files', () => {
  it.each([
    'eslint.config.mjs',
    'src/eslint.config.js',
    'tests/.eslintrc.json',
    'vite.config.js',
    'tests/vitest.config.ts',
    'vitest.workspace.ts',
    'playwright-ct.config.ts',
    'src/postcss.config.cjs',
    'src/.prettierrc',
    '.editorconfig',
    'src/tsconfig.json',
    'src/package.json',
    'sub/.npmrc',
    '.firebaserc',
    'actionlint.yaml',
  ])('refuses %s', async (file) => {
    const root = createOrdinary()
    write(root, file, '')
    expect(await settingsFiles({ root })).toMatchObject([{ file }])
  })

  it('accepts ordinary code and the files the project has', async () => {
    expect(await settingsFiles({ root: createOrdinary() })).toEqual([])
    expect(await settingsFiles({ root: repo })).toEqual([])
  })
})

describeFixture('suppressions', suppressions, {
  ...each(
    ['sonar', 'tsIgnore', 'tsNocheck', 'tsExpectError'].map((name) => `src/${name}.ts`),
    1,
  ),
  ...each(
    ['eslintDisable', 'eslintInline', 'v8Ignore', 'c8Ignore', 'nodeCoverage'].map((name) => `src/${name}.ts`),
    1,
  ),
  ...each(['src/istanbulIgnore.ts', 'src/gitleaksAllow.ts', '.github/workflows/zizmor.yml'], 1),
  'src/VueIgnore.vue': [2],
})

const ON_LINE_3 = ['skip', 'only', 'describeSkip', 'quotedSkip', 'chained', 'skipIf', 'runIf', 'todo', 'fails']

describeFixture('tests-policy', testsPolicy, {
  ...each(
    [
      ...ON_LINE_3,
      'optionSkip',
      'optionRetry',
      'contextSkip',
      'renamed',
      'namespace',
      'sharedFixture',
      'setConfig',
      'variableOptions',
      'sharedRetry',
      'computedRetry',
      'sharedConfigure',
      'sharedOptions',
      'sharedSpread',
      'spreadArguments',
    ].map((name) => `tests/${name}.test.ts`),
    3,
  ),
  ...each(
    ['snapshot', 'inlineSnapshot', 'errorSnapshot', 'aliasOnly', 'hookSkip', 'secondParameter', 'sharedSkip'].map(
      (name) => `tests/${name}.test.ts`,
    ),
    4,
  ),
  // The first is that testDir is missing.
  'playwright.config.ts': [1, 3, 4],
  'package.json': [2],
  'tests/__snapshots__/old.test.ts.snap': [0],
  // The sixth test is one too many.
  'tests/browser/journeys.spec.ts': [23],
})

describeFixture('tests-policy-loop', testsPolicy, { 'tests/browser/loop.spec.ts': [4] })

describeFixture('tests-policy-guard', testsPolicy, {
  'tests/browser/library.spec.ts': [2],
  'tests/browser/loaded.spec.ts': [3],
  'tests/browser/helper.ts': [1],
  'tests/browser/fixtures.ts': [3, 5, 5, 6, 7, 8],
  'tests/browser/bypass.spec.ts': [3, 4, 4],
  'tests/browser/context.spec.ts': [3, 4, 7, 7, 8],
  'tests/components/browser.test.ts': [1],
  'src/reexport.ts': [1],
  'src/settings.ts': [1, 2],
  'package.json': [4],
  'playwright.config.ts': [1, 4, 4],
})

describeFixture('public-content', publicContent, {
  'src/readsPrivate.ts': [1],
  'scripts/joinsPrivate.mjs': [3],
  'src/copyElement.html': [1],
  'src/copyElementUnquoted.html': [1],
  'src/copy.json': [1],
  'docs/link.md': [1],
  'docs/publicLink.md': [1],
  'docs/siteLink.md': [1],
  'docs/mail.md': [1],
})

describeFixture('no-ai', noAi, {
  'package.json': [3, 4, 5, 6, 9, 10, 11, 14],
  'src/data/firebaseAi.ts': [1],
  'src/data/dynamicAi.ts': [1],
  'src/data/reexportAi.ts': [1],
  'src/data/openai.ts': [1],
  'src/data/gateway.ts': [1],
  'src/data/router.ts': [1],
  'src/data/builtIn.ts': [1],
  'index.html': [1],
  'firebase.json': [1],
})

const filesIn = (findings: Finding[]) => findings.map((found) => found.file)

describe('public-content, with files made here so they are never stored', () => {
  // In two parts, because this file is checked too.
  const folder = ['pri', 'vat'].join('')
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0])

  it('rejects a tracked file in the private folder, also when the folder is ignored', async () => {
    const root = createProject({ '.gitignore': `${folder}/\n`, [`${folder}/x.txt`]: 'x' })
    expect(await publicContent({ root })).toEqual([])
    git(root, 'add', '--force', `${folder}/x.txt`)
    expect(filesIn(await publicContent({ root }))).toEqual([`${folder}/x.txt`])
  })

  it('rejects a link into the private folder', async () => {
    const root = createProject({ 'src/a.ts': '' })
    symlinkSync(`../${folder}/kilder`, join(root, 'src', 'link'))
    expect(filesIn(await publicContent({ root }))).toEqual(['src/link'])
  })

  it('rejects a service account key', async () => {
    const key = JSON.stringify({ type: 'service_account', project_id: 'demo' }, null, 2)
    const root = createProject({ 'config/key.json': key, 'config/other.json': '{ "type": "module" }' })
    expect(await publicContent({ root })).toMatchObject([{ file: 'config/key.json', line: 2 }])
  })

  it('rejects a file made to hold keys, by its name alone', async () => {
    const names = ['p12', 'pfx', 'jks', 'keystore', 'pem', 'key', 'p8'].map((ending) => `cert/real.brand.${ending}`)
    // The deliberate violations are not looked at otherwise.
    const files = ['KEY.PEM', ...names, 'tests/fixtures/violations/a.p12']
    const ordinary = ['src/keyboard.ts', 'src/book.key.ts', 'docs/pem.md']
    const root = createProject(Object.fromEntries([...files, ...ordinary].map((file) => [file, ''])))
    expect(new Set(filesIn(await publicContent({ root })))).toEqual(new Set(files))
  })

  it('knows a copy of books from a document that mentions its mark', async () => {
    const mark = ['"eeyo', 'rear"'].join('')
    const root = createProject({
      'docs/plan.md': `The mark \`${mark}:1\` is built from a constant.`,
      'docs/a.json': `{${mark}:1}`,
      'docs/b.json': `{\n  ${mark}: 1\n}`,
      'docs/c.md': `{${mark}:1,"books":[]}`,
    })
    expect(filesIn(await publicContent({ root }))).toEqual(['docs/a.json', 'docs/b.json', 'docs/c.md'])
  })

  it('rejects a file over 500 KB and accepts one of exactly 500 KB', async () => {
    const root = createProject({ 'src/large.txt': 'x'.repeat(500_001), 'src/fits.txt': 'x'.repeat(500_000) })
    expect(filesIn(await publicContent({ root }))).toEqual(['src/large.txt'])
  })

  it('accepts size and addresses in the two lists that npm writes, but in no other', async () => {
    const lock = `${'x'.repeat(600_000)} ${['somebody', 'example.org'].join('@')}`
    const root = createProject({
      'package-lock.json': lock,
      'scripts/firebase-tools/package-lock.json': lock,
      'src/package-lock.json': lock,
    })
    expect(new Set(filesIn(await publicContent({ root })))).toEqual(new Set(['src/package-lock.json']))
  })

  it('rejects an image outside the two folders for images', async () => {
    const root = createProject({
      'src/book.png': png,
      'docs/book.svg': '<svg />',
      'src/hidden.txt': png,
      'src/public/book.png': png,
      'public/book.png': png,
      'docs/guide/billeder/book.png': png,
    })
    const found = new Set(filesIn(await publicContent({ root })))
    expect(found).toEqual(new Set(['docs/book.svg', 'src/book.png', 'src/hidden.txt', 'src/public/book.png']))
  })

  it('looks in files with æ, ø and å in the name', async () => {
    const root = createProject({ 'docs/bøger.md': ['nogen', 'firma.dk'].join('@') })
    expect(await publicContent({ root })).toMatchObject([{ line: 1 }])
  })
})

describe('ignored-files', () => {
  it('rejects a file that .gitignore hides from the other checks', async () => {
    const root = createProject({
      '.gitignore': 'src/hidden.ts\nsecret-*\n.DS_Store\ndist/\n',
      'src/hidden.ts': '',
      'src/seen.ts': '',
      'tests/secret-æ.test.ts': '',
      'eslint/secret-rule.js': '',
      'scripts/secret-check.mjs': '',
      'src/.DS_Store': '',
      'dist/index.html': '',
    })
    const hidden = ['eslint/secret-rule.js', 'scripts/secret-check.mjs', 'src/hidden.ts', 'tests/secret-æ.test.ts']
    expect(filesIn(await ignoredFiles({ root }))).toEqual(hidden)
  })

  it('accepts ordinary code', async () => {
    expect(await ignoredFiles({ root: createOrdinary() })).toEqual([])
  })
})

describe('licenses', () => {
  interface Package {
    license?: string
    version?: string
    text?: string
  }

  function createWith(packages: Record<string, Package>) {
    const root = createProject()
    mkdirSync(join(root, 'node_modules', 'installed'), { recursive: true })
    const entries: [string, object][] = Object.entries(packages).map(([name, { license, version = '1.0.0', text }]) => {
      if (text) write(root, `node_modules/${name}/LICENSE`, text)
      return [`node_modules/${name}`, { version, license }]
    })
    write(root, 'package-lock.json', JSON.stringify({ packages: { '': {}, ...Object.fromEntries(entries) } }))
    return root
  }

  const messages = async (packages: Record<string, Package>) =>
    (await licenses({ root: createWith(packages) })).map((found) => found.message)

  it.each([
    'GPL-3.0',
    'LGPL-3.0-only',
    'UNLICENSED',
    'SEE LICENSE IN LICENSE',
    'MIT AND GPL-3.0',
    '(MIT OR ISC) AND GPL-3.0',
    'MIT with changes',
    '(MIT',
    '',
  ])('rejects "%s"', async (license) => {
    expect(await messages({ bad: { license } })).toHaveLength(1)
  })

  it('rejects a package without a licence', async () => {
    expect(await messages({ bad: {} })).toEqual(['bad 1.0.0 oplyser ingen licens. Vælg en anden pakke.'])
  })

  it.each(['MIT', 'OFL-1.1', '(MIT OR GPL-3.0)', 'GPL-3.0 OR (ISC AND MIT)'])('accepts "%s"', async (license) => {
    expect(await messages({ good: { license } })).toEqual([])
  })

  it('accepts the looked-up packages in exactly the version that was looked at', async () => {
    const license = 'public domain'
    expect(await messages({ 'deep-freeze': { license, version: '0.0.1' } })).toEqual([])
    expect(await messages({ 'deep-freeze': { license, version: '0.0.2' } })).toHaveLength(1)
    expect(await messages({ 'deep-freeze': { license: 'GPL-3.0', version: '0.0.1' } })).toHaveLength(1)
    expect(await messages({ other: { license, version: '0.0.1' } })).toHaveLength(1)
  })

  it('accepts sonarjs, whose file and package information differ, in the approved version only', async () => {
    const sonarjs = { license: 'LGPL-3.0-only', text: 'SONAR Source-Available License v1.0\n' }
    expect(await messages({ 'eslint-plugin-sonarjs': { ...sonarjs, version: '4.2.3' } })).toEqual([])
    expect(await messages({ 'eslint-plugin-sonarjs': { ...sonarjs, version: '4.2.4' } })).toHaveLength(2)
  })

  const mit = 'MIT License\n\nCopyright (c) Someone\n\nPermission is hereby granted, free of charge\n'

  it.each([
    ['Source-Available', 'SONAR Source-Available License v1.0\n'],
    ['Business Source License', 'Business Source License 1.1\n'],
    ['Server Side Public License', 'Server Side Public License\nVERSION 1\n'],
    ['Elastic License', 'Elastic License 2.0\n'],
    ['Commons Clause', `${mit}\n"Commons Clause" License Condition v1.0\n`],
    ['Non-competitive', `${mit}\nYou may only use it for a Non-competitive\npurpose.\n`],
    ['PolyForm', '# PolyForm Shield License 1.0.0\n'],
    ['GNU AFFERO GENERAL PUBLIC LICENSE', '        GNU AFFERO GENERAL PUBLIC LICENSE\n  Version 3\n'],
    ['GNU GENERAL PUBLIC LICENSE', '        GNU GENERAL PUBLIC LICENSE\n  Version 3\n'],
  ])('rejects a package that says MIT when its file says %s', async (sign, text) => {
    const found = await messages({ bad: { license: 'MIT', text } })
    expect(found).toHaveLength(1)
    expect(found[0]).toContain(`siger "${sign}"`)
  })

  it.each([
    ['its own licence', mit],
    ['the licences of others', `${mit}\nThird-party notices\n\nparts are under the Elastic License\n`],
    [
      'the GNU licences as an alternative',
      `Mozilla Public License\n${'x '.repeat(400)}GNU Affero General Public License`,
    ],
  ])('accepts a file that mentions %s', async (_, text) => {
    expect(await messages({ good: { license: 'MIT', text } })).toEqual([])
  })

  it('is red when the packages are not installed', async () => {
    const root = createProject({ 'package-lock.json': '{ "packages": {} }' })
    expect(filesIn(await licenses({ root }))).toEqual(['node_modules'])
  })
})

describe('build-output', () => {
  const version = (values: object) =>
    JSON.stringify({ version: '1.0.0', commit: 'abc', environment: 'production', ...values })

  function createBuild(files: Record<string, string> = {}) {
    const build = {
      'index.html': '<html></html>',
      'version.json': version({}),
      'assets/index-1.js': 'let a=1',
      ...files,
    }
    return createProject(Object.fromEntries(Object.entries(build).map(([file, text]) => [`dist/${file}`, text])))
  }

  it('accepts a clean production build', async () => {
    expect(await buildOutput({ root: createBuild() })).toEqual([])
  })

  it.each(['demo-laesel', 'laesel-emulator-enabled', 'ComponentGallery', 'component-gallery', 'Komponentsiden'])(
    'rejects "%s"',
    async (word) => {
      const root = createBuild({ 'assets/index-1.js': `let a="${word}"` })
      const found = await buildOutput({ root })
      expect(filesIn(found)).toEqual(['dist/assets/index-1.js'])
      expect(found[0]?.message).toContain("if (import.meta.env.MODE !== 'production')")
    },
  )

  it('rejects the component page when only the file name shows it', async () => {
    const root = createBuild({ 'assets/ComponentGallery-1.js': 'let a=1' })
    expect(filesIn(await buildOutput({ root }))).toEqual(['dist/assets/ComponentGallery-1.js'])
  })

  it.each([
    ['is not JSON', 'x'],
    ['has no commit', version({ commit: undefined })],
    ['has an empty version', version({ version: '' })],
    ['is for another environment', version({ environment: 'qa' })],
  ])('rejects a version file that %s', async (_, text) => {
    const root = createBuild({ 'version.json': text })
    expect(filesIn(await buildOutput({ root }))).toEqual(['dist/version.json'])
  })

  it('is red when nothing is built', async () => {
    expect(filesIn(await buildOutput({ root: createProject() }))).toEqual(['dist/index.html'])
  })
})

it('a check is red outside a Git project, where it cannot list any files', async () => {
  const root = createProject()
  await expect(colors({ root })).rejects.toThrow('Git fandt ingen filer')
})
