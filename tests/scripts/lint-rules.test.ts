import { cpSync } from 'node:fs'
import { join, relative } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { byCode } from '../../scripts/lib/files.mjs'
import {
  createFromFixture,
  createOrdinary,
  createProject,
  firebaseConfig,
  link,
  removeProjects,
  repo,
  run,
  secretKey,
  webKey,
  write,
} from './project'

const layers = 'boundaries/dependencies'
const danish = 'laesel/no-danish-outside-texts'
const syntax = 'no-restricted-syntax'
const templateSyntax = 'vue/no-restricted-syntax'
const place = 'laesel/file-place'
const reexport = 'laesel/no-firebase-reexport'
const fixedText = 'laesel/no-fixed-text-in-template'
const asAUser = 'laesel/tests-as-a-user'

// One file for each violation, and the rules that must reject it.
const EXPECTED: Record<string, string[]> = {
  'src/components/atoms/ImportsOrganism.vue': [layers],
  'src/components/atoms/ImportsAtom.vue': [layers],
  'src/components/atoms/dynamicOrganism.ts': [layers],
  'src/components/atoms/reexportsOrganism.ts': [layers],
  'src/components/atoms/typeOfOrganism.ts': [layers],
  'src/components/atoms/importsRouter.ts': [layers],
  'src/components/atoms/missingFile.ts': ['boundaries/no-unknown-dependencies'],
  'src/components/atoms/computedImport.ts': [syntax],
  'src/components/atoms/globImport.ts': [syntax],
  'src/router.ts': [syntax],
  'src/components/molecules/ImportsUpwards.vue': [layers],
  'src/components/NoLayer.vue': ['boundaries/no-unknown-files'],
  'src/logic/passesOnComponent.ts': [layers],
  'src/composables/useShelf.ts': [layers],
  'src/composables/usePalette.ts': [layers],
  'src/composables/useBooks.ts': ['no-restricted-imports'],
  'src/composables/ToastPanel.vue': [place],
  'src/components/atoms/UsesToast.vue': [layers],
  'src/components/molecules/UsesToast.vue': [layers],
  'src/data/usesToast.ts': [layers],
  'src/design/usesToast.ts': [layers],
  'src/logic/usesToast.ts': [layers],
  'src/texts/usesToast.ts': [layers],
  'src/components/pages/UsesFirestore.vue': ['no-restricted-imports'],
  'src/components/pages/dynamicFirebase.ts': [syntax],
  'src/components/pages/templateQuoteFirebase.ts': [syntax],
  'src/components/pages/reexportsFirebase.ts': ['no-restricted-imports'],
  'src/components/pages/pathToFirebase.ts': ['no-restricted-imports'],
  'src/components/pages/typeOfFirebase.ts': [syntax],
  'src/components/atoms/RawHtml.vue': ['vue/no-v-html'],
  'src/components/atoms/BoundHtml.vue': [templateSyntax],
  'src/components/atoms/ObjectHtml.vue': [templateSyntax],
  'src/components/atoms/scriptHtml.ts': [syntax],
  'src/logic/danishName.ts': [danish],
  'src/logic/danishText.ts': [danish],
  'src/logic/danishTemplateLiteral.ts': [danish],
  'scripts/danishName.mjs': [danish],
  'src/components/atoms/DanishTemplate.vue': ['vue/no-bare-strings-in-template'],
  'src/components/atoms/DanishProp.vue': [danish, fixedText],
  'src/components/atoms/DanishExpression.vue': [danish, fixedText],
  'src/components/atoms/MustacheText.vue': [fixedText],
  'src/components/atoms/MustacheTemplateText.vue': [fixedText],
  'src/components/molecules/PropText.vue': [fixedText],
  'src/components/molecules/BoundPropText.vue': [fixedText],
  'src/components/atoms/AriaText.vue': ['vue/no-bare-strings-in-template'],
  'src/components/atoms/NoLang.vue': ['vue/block-lang'],
  'src/design/wrong.js': [place],
  'src/data/BookPanel.vue': [place],
  'src/components/atoms/UsesGlobal.vue': ['vue/no-undef-components'],
  'src/logic/registersComponent.ts': [syntax],
  'src/data/firebase.ts': [reexport],
  'src/data/reexportsAll.ts': [reexport],
  'src/data/passesOnImport.ts': [reexport],
  'src/data/passesOnValue.ts': [reexport],
  'src/data/passesOnSpread.ts': [reexport],
  'src/components/atoms/fragmentHtml.ts': [syntax],
  'src/components/atoms/parserHtml.ts': [syntax],
  'src/components/atoms/writeHtml.ts': ['@typescript-eslint/no-deprecated', syntax, 'sonarjs/deprecation'],
  // Written below, so the key is never stored.
  'src/data/otherConfig.ts': ['sonarjs/no-hardcoded-secrets'],
  'src/data/firebaseConfig.ts': ['laesel/only-web-key'],
  'src/logic/forgottenAwait.ts': ['@typescript-eslint/no-floating-promises'],
  'src/data/unsafeValue.ts': ['@typescript-eslint/no-unsafe-assignment'],
  'src/logic/evaluates.ts': ['no-eval', 'sonarjs/code-eval'],
  'src/logic/switchedOff.ts': ['eqeqeq'],
  'src/logic/tangled.ts': ['sonarjs/no-nested-conditional'],
  'src/logic/sameBranches.ts': ['sonarjs/no-all-duplicated-branches'],
  'src/components/atoms/SameBranches.vue': ['sonarjs/no-all-duplicated-branches'],
  'tests/components/findsByWords.ts': [asAUser],
  'tests/components/expectsWords.ts': [asAUser],
  'tests/components/findsByClass.ts': [asAUser],
  'tests/composables/snapshot.ts': [asAUser],
  'tests/browser/findsByWords.ts': [asAUser],
  'tests/browser/expectsWords.ts': [asAUser],
}

const NEEDS_TYPES = [
  '@typescript-eslint/no-floating-promises',
  '@typescript-eslint/no-unsafe-assignment',
  '@typescript-eslint/no-deprecated',
  'sonarjs/deprecation',
]

type Results = Map<string, string[]>

async function lint(root: string, config: string): Promise<Results> {
  const eslint = join(repo, 'node_modules', 'eslint', 'bin', 'eslint.js')
  const { stdout, stderr } = await run(root, [eslint, '.', '-c', config, '--format=json'])
  if (!stdout) throw new Error(stderr)
  const files = JSON.parse(stdout) as { filePath: string; messages: { ruleId: string | null; message: string }[] }[]
  return new Map(
    files.map(({ filePath, messages }) => [
      relative(root, filePath),
      // Without a rule it is either a file that cannot be read, which must not pass for a rule that
      // works, or the remark that comments cannot switch rules off.
      [...new Set(messages.map(({ ruleId, message }) => ruleId ?? message))]
        .filter((rule) => !rule.includes("'noInlineConfig'"))
        .toSorted(byCode),
    ]),
  )
}

function createLintProject(root: string) {
  const settings = ['eslint', 'eslint.config.js', 'eslint.fast.config.js', '.gitignore', 'package.json']
  const types = ['tsconfig.json', 'tsconfig.base.json', 'tsconfig.app.json', 'tsconfig.node.json']
  for (const name of [...settings, ...types]) cpSync(join(repo, name), join(root, name), { recursive: true })
  link(root, 'node_modules')
  return root
}

describe('ESLint', () => {
  let bad: Results
  let ordinary: Results
  let fast: Results

  beforeAll(async () => {
    const violations = createLintProject(createFromFixture('eslint'))
    write(violations, 'src/data/otherConfig.ts', `export const apiKey = '${webKey()}'\n`)
    write(violations, 'src/data/firebaseConfig.ts', `${firebaseConfig()}export const token = '${secretKey()}'\n`)
    ;[bad, fast, ordinary] = await Promise.all([
      lint(violations, 'eslint.config.js'),
      lint(violations, 'eslint.fast.config.js'),
      lint(createLintProject(createOrdinary()), 'eslint.config.js'),
    ])
  })

  afterAll(removeProjects)

  it.each(Object.entries(EXPECTED))('rejects %s', (file, rules) => {
    expect(bad.get(file)).toEqual(rules)
  })

  it('accepts ordinary code', () => {
    expect(ordinary.size).toBeGreaterThan(15)
    expect([...ordinary].filter(([, rules]) => rules.length > 0)).toEqual([])
  })

  it('finds nothing in the files that the violations use', () => {
    const others = [...bad].filter(([file]) => !(file in EXPECTED))
    expect(others.length).toBeGreaterThan(0)
    expect(others.filter(([, rules]) => rules.length > 0)).toEqual([])
  })

  it('finds the same without type information, except what needs types', () => {
    for (const [file, rules] of Object.entries(EXPECTED)) {
      expect([file, fast.get(file)]).toEqual([file, rules.filter((rule) => !NEEDS_TYPES.includes(rule))])
    }
  })
})

describe('types', () => {
  afterAll(removeProjects)

  it('rejects Node code in the app and accepts it in a test', async () => {
    const root = createProject()
    for (const name of ['tsconfig.base.json', 'tsconfig.app.json', 'tsconfig.node.json']) {
      cpSync(join(repo, name), join(root, name))
    }
    link(root, 'node_modules')
    const line = 'export const home = process.env.HOME\n'
    write(root, 'src/home.ts', line)
    write(root, 'tests/home.test.ts', line)
    const vueTsc = join(repo, 'node_modules', 'vue-tsc', 'bin', 'vue-tsc.js')
    const [app, node] = await Promise.all(
      ['tsconfig.app.json', 'tsconfig.node.json'].map((config) => run(root, [vueTsc, '--noEmit', '-p', config])),
    )
    expect(app?.stdout).toContain("src/home.ts(1,21): error TS2591: Cannot find name 'process'")
    expect(app?.stdout).not.toContain('tests/home.test.ts')
    expect(node).toEqual({ status: 0, stdout: '', stderr: '' })
  })
})
