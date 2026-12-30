// The steps that look at the code itself: types, rules, tests and the build.
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { checkProgramFingerprint, isCheckProgram, readProof, removeProof, writeProof } from './fingerprint.mjs'
import { git } from './files.mjs'
import { isTestHostingCurrent } from '../make-test-hosting.mjs'
import { shortenDetails } from './red-tests.mjs'
import { failed, isNotCreatedYet, localPath, node, root, withTemporaryFolder } from './step-tools.mjs'

const FIVE_MINUTES = 300_000
/** Tests in these folders run in the projects "emulator" and "emulator-alone" in vitest.config.ts. */
export const EMULATOR_TESTS = ['tests/rules', 'tests/security', 'tests/emulator']

// Every tool gets its settings by name. Left alone, it may find another file that nobody has approved.
const vitest = (projects, workers, args) => [
  join('node_modules', 'vitest', 'vitest.mjs'),
  'run',
  '--config=vitest.config.ts',
  ...projects.map((name) => `--project=${name}`),
  `--maxWorkers=${workers}`,
  ...args,
]

/** `command` is what Node runs, as in node(command). */
const withEmulators = (only, command) => [
  ...[join('scripts', 'with-emulators.mjs'), `--only=${only}`, '--'],
  ...[process.execPath, ...command],
]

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

export async function format() {
  const program = join('node_modules', 'prettier', 'bin', 'prettier.cjs')
  const result = await node([program, '--config=.prettierrc.json', '--no-editorconfig', '--list-different', '.'])
  const files = result.stdout.split('\n').filter(Boolean)
  // 1 is files that look different. Everything else than 0 and 1 means that a file could not be read.
  if (result.problem || result.code > 1 || (!result.ok && files.length === 0)) {
    return { findings: [failed('.prettierrc.json', 'Prettier kunne ikke køre.', result)] }
  }
  return {
    findings: files.map((file) => ({
      file,
      message: `Filen er ikke sat rigtigt op. Kør: npx prettier --write ${file}`,
    })),
  }
}

export async function lint() {
  const program = join('node_modules', 'eslint', 'bin', 'eslint.js')
  const settings = ['--config=eslint.config.js', '--no-inline-config', '--max-warnings=0']
  const result = await node([program, '.', ...settings, '--format=json'])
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
  // Work that is not on a branch yet is also only a few files.
  if (main === head && !(await git(root, 'status', '--porcelain'))) {
    return { args: [], note: 'Alle tests er kørt, fordi du står på main uden ændringer.' }
  }
  // Vitest cannot tell which tests used a file that is gone.
  const gone = await git(root, 'diff', '--name-only', '--no-renames', '--diff-filter=D', 'main')
  if (gone) return { args: [], note: 'Alle tests er kørt, fordi der er slettet eller flyttet filer.' }
  return { args: ['--changed', 'main'], note: 'Kun tests, som ændringerne siden main kan påvirke, er kørt.' }
}

/** The quick check leaves the tests of the check program out, so it must say when they matter. */
async function checkProgramNote() {
  const hasMain = await git(root, 'rev-parse', '--verify', '--quiet', 'refs/heads/main').catch(() => undefined)
  const advice = 'Kør den fulde kontrol: npm run check'
  // Without main nobody can tell what has changed.
  if (!hasMain) return [`Kontrolprogrammet er ikke afprøvet her. Er det ændret: ${advice}`]
  const changed = await Promise.all([
    git(root, 'diff', '--name-only', '--no-renames', '-z', 'main'),
    git(root, 'ls-files', '--others', '--exclude-standard', '-z'),
  ])
  const names = changed.join('').split('\0').filter(Boolean)
  if (!names.some(isCheckProgram)) return []
  return [`Kontrolprogrammet eller dets indstillinger er ændret og er ikke afprøvet her. ${advice}`]
}

export async function tests({ quick, workers }) {
  if (!quick) return allTests(workers)
  const { args, note } = await changedSinceMain()
  const command = vitest(['unit', 'components'], workers, args)
  const report = await runVitest('tests', command, { mayBeEmpty: args.includes('--changed') })
  return { ...report, notes: [...report.notes, note, ...(await checkProgramNote())] }
}

/** One run for all of them, so the coverage also counts what only the tests with emulators reach. */
async function allTests(workers) {
  const folders = EMULATOR_TESTS.filter((folder) => existsSync(join(root, folder)))
  const command = vitest(
    ['unit', 'components', ...(folders.length > 0 ? ['emulator', 'emulator-alone'] : [])],
    workers,
    ['--coverage'],
  )
  const report = await runVitest('tests', folders.length > 0 ? withEmulators('auth,firestore', command) : command)
  // Among the other tests nobody would notice that these did not run.
  const isSilent = (folder) => !report.tests.some(({ file }) => file.startsWith(`${folder}/`))
  const silent = report.tests ? folders.filter(isSilent) : []
  const missing = ['src/logic', ...EMULATOR_TESTS].filter(isNotCreatedYet)
  return {
    ...report,
    findings: [
      ...report.findings,
      ...silent.map((file) => ({ file, message: 'Der blev ikke kørt nogen tests i mappen.' })),
    ],
    notes: [...report.notes, ...(missing.length > 0 ? [`Findes ikke endnu: ${missing.join(', ')}.`] : [])],
  }
}

const SCRIPTS_PROOF = 'scripts'

/**
 * The tests of the check program itself. They take most of the time and only depend on their own files,
 * so they are skipped when all of those are as they were at the last green run.
 */
export async function scripts({ workers, mayReuse }) {
  const before = await checkProgramFingerprint()
  const last = await readProof(SCRIPTS_PROOF)
  if (mayReuse && last?.fingerprint === before) {
    const when = new Date(last.finishedAt).toLocaleString('da-DK', { dateStyle: 'short', timeStyle: 'short' })
    const reason = `Kontrolprogrammet er ikke ændret, siden dets tests var grønne ${when}.`
    return { findings: [], skipped: true, notes: [`${reason} Kør dem alligevel: npm run check -- --all`] }
  }
  await removeProof(SCRIPTS_PROOF)
  const report = await runVitest('scripts', vitest(['scripts'], workers, []))
  if (report.findings.length === 0 && before === (await checkProgramFingerprint())) {
    await writeProof(SCRIPTS_PROOF, { fingerprint: before })
  }
  return report
}

/** For tests that never began, or ended wrong. The reason is the last a program said. */
const stopped = (file, message, { problem, stderr, stdout }) => ({
  file,
  message,
  details: [stderr.trim() || stdout.trim(), problem].filter(Boolean).join('\n'),
  isEnd: true,
})

/** Runs a command from vitest() and reads its report. `name` is that of the step. */
async function runVitest(name, command, { mayBeEmpty = false } = {}) {
  const report = await withTemporaryFolder(async (folder) => {
    const file = join(folder, 'tests.json')
    const output = ['--reporter=json', `--outputFile=${file}`]
    const result = await node([...command, ...output], { timeout: FIVE_MINUTES })
    const answer = await readFile(file, 'utf8').then(JSON.parse, () => undefined)
    if (!answer) {
      const nothingToRun = mayBeEmpty && result.ok
      return { findings: nothingToRun ? [] : [stopped('tests', 'Testene kunne ikke køre.', result)] }
    }
    return readReport(answer, result, mayBeEmpty)
  })
  return shortenDetails(name, report)
}

function readReport(report, result, mayBeEmpty) {
  const all = report.testResults.flatMap(({ name, assertionResults }) =>
    assertionResults.map((test) => ({ ...test, file: localPath(name) })),
  )
  const findings = all
    .filter(({ status }) => status !== 'passed')
    .map(({ status, file, fullName, failureMessages }) => ({
      file,
      ...(status === 'failed'
        ? { message: `Testen "${fullName}" fejler.`, details: failureMessages?.[0] ?? '' }
        : { message: `Testen "${fullName}" blev ikke kørt (${status}).` }),
    }))
  for (const { name, status, assertionResults, message } of report.testResults) {
    if (status !== 'passed' && assertionResults.every((test) => test.status === 'passed')) {
      findings.push({ file: localPath(name), message: 'Testfilen kunne ikke køre.', details: message })
    }
  }
  if (all.length === 0 && !mayBeEmpty) findings.push({ file: 'tests', message: 'Der blev ikke kørt nogen tests.' })
  if (!result.ok && findings.length === 0) {
    findings.push(stopped('tests', 'Testene lykkedes, men kørslen fejlede. Det kan være for lav dækning.', result))
  }
  return { findings, tests: all.map(({ file, fullName, duration }) => ({ file, name: fullName, ms: duration ?? 0 })) }
}

/** The browser tests use a build of their own, which knows the emulators. dist is for real users. */
export async function browser() {
  if (!isTestHostingCurrent()) {
    const message = 'Filen passer ikke med firebase.json. Kør: node scripts/make-test-hosting.mjs'
    return { findings: [{ file: 'firebase.test.json', message }] }
  }
  const built = await buildFor('e2e', 'dist-e2e')
  if (built.findings.length > 0) return built
  const command = [join('node_modules', '@playwright', 'test', 'cli.js'), 'test', '--config=playwright.config.ts']
  const options = ['--forbid-only', '--retries=0', '--reporter=json']
  const result = await node(withEmulators('auth,firestore,hosting', [...command, ...options]), {
    timeout: FIVE_MINUTES,
  })
  return shortenDetails('browser', readBrowserReport(result))
}

const testsIn = ({ file, specs = [], suites = [] }) => [
  ...specs.map(({ title, tests: [{ results }] }) => ({ file: `tests/browser/${file}`, name: title, ...results[0] })),
  ...suites.flatMap(testsIn),
]

const textOf = (errors) => errors.map(({ message }) => message).join('\n')

function readBrowserReport(result) {
  // Without a report the tests never began, and what the programs said is the best explanation there is.
  let report = { errors: [] }
  try {
    report = JSON.parse(result.stdout)
  } catch {
    result.problem ??= 'Der kom intet svar fra testene.'
  }
  const all = testsIn(report)
  const findings = all
    .filter(({ status }) => status !== 'passed')
    .map(({ file, name, status, errors }) => ({
      file,
      message: `Browsertesten "${name}" fejler (${status}).`,
      details: textOf(errors),
    }))
  if (report.errors.length > 0) {
    findings.push({
      file: 'tests/browser',
      message: 'Browsertestene kunne ikke køre.',
      details: textOf(report.errors),
    })
  }
  if (findings.length === 0 && (!result.ok || all.length === 0)) {
    findings.push(stopped('tests/browser', 'Browsertestene kunne ikke køre.', result))
  }
  return { findings, tests: all.map(({ file, name, duration }) => ({ file, name, ms: duration })) }
}

export const build = () => buildFor('production', 'dist')

async function buildFor(mode, folder) {
  const program = join('node_modules', 'vite', 'bin', 'vite.js')
  const settings = ['--config', 'vite.config.ts', '--mode', mode]
  const result = await node([program, 'build', ...settings, '--outDir', folder, '--emptyOutDir'])
  return { findings: result.ok ? [] : [failed('vite.config.ts', `Appen kan ikke bygges (${mode}).`, result)] }
}
