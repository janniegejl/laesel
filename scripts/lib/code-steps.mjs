// The steps that look at the code itself: types, rules, tests and the build.
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { git } from './files.mjs'
import { failed, isNotCreatedYet, localPath, node, root, withTemporaryFolder } from './step-tools.mjs'

const VITEST = join('node_modules', 'vitest', 'vitest.mjs')
const FIVE_MINUTES = 300_000

export async function types() {
  const halves = ['tsconfig.app.json', 'tsconfig.node.json']
  const program = join('node_modules', 'vue-tsc', 'bin', 'vue-tsc.js')
  const results = await Promise.all(
    halves.map((config) => node([program, '--noEmit', '--pretty', 'false', '-p', config])),
  )
  return { findings: results.flatMap((result, index) => (result.ok ? [] : typeErrors(result, halves[index]))) }
}

function typeErrors(result, config) {
  const errors = [...result.stdout.matchAll(/^(.+?)\((\d+),\d+\): error (TS\d+: .+)$/gm)]
  if (errors.length === 0) return [failed(config, 'Typerne kunne ikke kontrolleres.', result)]
  return errors.map(([, file, line, message]) => ({ file, line: Number(line), message: `Typefejl. ${message}` }))
}

export async function lint() {
  const program = join('node_modules', 'eslint', 'bin', 'eslint.js')
  const result = await node([program, '.', '--no-inline-config', '--max-warnings=0', '--format=json'])
  // 0 is no errors and 1 is errors in the code. Everything else means ESLint itself stopped.
  if (result.problem || result.code > 1)
    return { findings: [failed('eslint.config.js', 'ESLint kunne ikke køre.', result)] }
  const files = JSON.parse(result.stdout)
  if (files.length === 0) throw new Error('ESLint fandt ingen filer at kontrollere.')
  const findings = files.flatMap(({ filePath, messages }) =>
    messages.map(({ line, ruleId, message }) => ({
      file: localPath(filePath),
      line,
      message: `${message} (regel: ${ruleId ?? 'filen kan ikke læses'})`,
    })),
  )
  if (!result.ok && findings.length === 0) findings.push(failed('eslint.config.js', 'ESLint fejlede.', result))
  return { findings }
}

/** The quick check only runs tests that the changes since main can affect. */
async function changedSinceMain() {
  const hash = (name) => git(root, 'rev-parse', '--verify', '--quiet', name).catch(() => undefined)
  const [main, head] = await Promise.all([hash('refs/heads/main'), hash('HEAD')])
  if (!main) return { args: [], note: 'Alle tests er kørt, fordi branchen main ikke findes her.' }
  if (main === head) return { args: [], note: 'Alle tests er kørt, fordi du står på main.' }
  // Vitest cannot tell which tests used a file that is gone.
  const gone = await git(root, 'diff', '--name-only', '--no-renames', '--diff-filter=D', 'main')
  if (gone) return { args: [], note: 'Alle tests er kørt, fordi der er slettet eller flyttet filer.' }
  return { args: ['--changed', 'main'], note: 'Kun tests, som ændringerne siden main kan påvirke, er kørt.' }
}

const CHECK_PROGRAM =
  /^(scripts|eslint|tests\/scripts|tests\/fixtures)\/|^[^/]*\.(json|toml|ts|js)$|^\.(git|prettier)\w*$/

/** The quick check leaves the tests of the check program out, so it must say when they matter. */
async function checkProgramNote() {
  const hasMain = await git(root, 'rev-parse', '--verify', '--quiet', 'refs/heads/main').catch(() => undefined)
  const changed = hasMain
    ? await Promise.all([
        git(root, 'diff', '--name-only', '--no-renames', '-z', 'main'),
        git(root, 'ls-files', '--others', '--exclude-standard', '-z'),
      ])
    : undefined
  // Without main nobody can tell what has changed, so then it is always said.
  if (
    changed &&
    !changed
      .join('')
      .split('\0')
      .some((file) => CHECK_PROGRAM.test(file))
  )
    return []
  return [
    'Kontrolprogrammet eller dets indstillinger er ændret og er ikke afprøvet her. Kør den fulde kontrol: npm run check',
  ]
}

export async function tests({ quick, workers }) {
  const { args, note } = quick ? await changedSinceMain() : { args: ['--coverage'] }
  const notes = note ? [note, ...(await checkProgramNote())] : []
  if (!quick)
    notes.push(...['src/logic', 'src/data'].filter(isNotCreatedYet).map((folder) => `${folder}/: ikke relevant endnu.`))
  const projects = ['unit', 'components', ...(quick ? [] : ['scripts'])].map((name) => `--project=${name}`)
  const command = [VITEST, 'run', ...projects, `--maxWorkers=${workers}`, ...args]
  const report = await runVitest((output) => node([...command, ...output], { timeout: FIVE_MINUTES }), {
    mayBeEmpty: args.includes('--changed'),
  })
  return { ...report, notes }
}

/** Runs vitest through `start`, which gets the arguments that make it write a report. */
async function runVitest(start, { mayBeEmpty = false } = {}) {
  return withTemporaryFolder(async (folder) => {
    const file = join(folder, 'tests.json')
    const result = await start(['--reporter=json', `--outputFile=${file}`])
    const report = await readFile(file, 'utf8').then(JSON.parse, () => undefined)
    if (!report) {
      const nothingToRun = mayBeEmpty && result.ok
      return { findings: nothingToRun ? [] : [failed('tests', 'Testene kunne ikke køre.', result)] }
    }
    return readReport(report, result, mayBeEmpty)
  })
}

function readReport(report, result, mayBeEmpty) {
  const all = report.testResults.flatMap(({ name, assertionResults }) =>
    assertionResults.map((test) => ({ ...test, file: localPath(name) })),
  )
  const findings = all
    .filter(({ status }) => status !== 'passed')
    .map(({ status, file, fullName, failureMessages }) => ({
      file,
      message:
        status === 'failed'
          ? `Testen "${fullName}" fejler.\n${(failureMessages?.[0] ?? '').split('\n').slice(0, 8).join('\n')}`
          : `Testen "${fullName}" blev ikke kørt (${status}).`,
    }))
  for (const { name, status, assertionResults, message } of report.testResults) {
    if (status !== 'passed' && assertionResults.every((test) => test.status === 'passed')) {
      findings.push({ file: localPath(name), message: `Testfilen kunne ikke køre.\n${message}` })
    }
  }
  if (all.length === 0 && !mayBeEmpty) findings.push({ file: 'tests', message: 'Der blev ikke kørt nogen tests.' })
  if (!result.ok && findings.length === 0) {
    findings.push(failed('tests', 'Testene lykkedes, men kørslen fejlede. Det kan være for lav dækning.', result))
  }
  return { findings, tests: all.map(({ file, fullName, duration }) => ({ file, name: fullName, ms: duration ?? 0 })) }
}

const withEmulators = (only, command) => [join('scripts', 'with-emulators.mjs'), `--only=${only}`, '--', ...command]

export const rules = () =>
  runVitest((output) =>
    node(withEmulators('auth,firestore', [process.execPath, VITEST, 'run', '--project=rules', ...output]), {
      timeout: FIVE_MINUTES,
    }),
  )

export async function browser() {
  const program = join('node_modules', '@playwright', 'test', 'cli.js')
  const command = [process.execPath, program, 'test', '--forbid-only', '--retries=0', '--reporter=line']
  const result = await node(withEmulators('auth,firestore,hosting', command), { timeout: FIVE_MINUTES })
  return { findings: result.ok ? [] : [failed('tests/browser', 'Browsertestene fejler.', result)] }
}

export async function build() {
  const program = join('node_modules', 'vite', 'bin', 'vite.js')
  const result = await node([program, 'build', '--mode', 'production', '--outDir', 'dist', '--emptyOutDir'])
  return { findings: result.ok ? [] : [failed('vite.config.ts', 'Appen kan ikke bygges.', result)] }
}
