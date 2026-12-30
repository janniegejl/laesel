// No test may be skipped, repeated until it passes, or compared with a stored snapshot.
// At most five browser tests, and none without the guard in tests/browser/fixtures.ts. The files are parsed, so quotes and line breaks make no difference.
import ts from 'typescript'
import { listFiles, readText, lineOf } from '../lib/files.mjs'
import { UNREADABLE, findUses, walk } from '../lib/test-code.mjs'

const MAX_BROWSER_TESTS = 5
const BROWSER_TESTS = 'tests/browser/'
const GUARD = `${BROWSER_TESTS}fixtures.ts`
const BROWSER_LIBRARY = /^(@playwright\/test|playwright(-core)?)(\/|$)/

const SKIPPING = ['skip', 'only', 'skipIf', 'runIf', 'todo', 'fixme', 'fail', 'fails']
const REPEATING = ['retry', 'retries', 'repeats', 'repeatEach']
const SNAPSHOT = /^(toMatch(Inline|File|Aria)?Snapshot|toThrowErrorMatching(Inline)?Snapshot|toHaveScreenshot)$/

const TEST_FILE = /(^tests\/|\.(test|spec)\.)/
const CONFIG_FILE = /^(vitest|vite|playwright)\.[\w.-]*$/
const BROWSER_CONFIG = /^playwright\.[\w.-]*$/
/** What a config file needs from the library. Neither can open a page. */
const FOR_CONFIG = ['defineConfig', 'devices']
/** Switches the security headers off. Refused in all code, as a config can get it from anywhere. In two parts, so this file may name it. */
const NO_HEADERS = ['bypass', 'setBypass', 'Page.setBypass'].map((start) => `${start}CSP`)
/** Opens a page the guard does not see. */
const AROUND_GUARD = [...NO_HEADERS, 'newContext', 'newCDPSession']
/** The ways to the same from inside a browser test: browser.newPage(), and playwright.chromium. */
const AROUND_GUARD_IN_TESTS = [...AROUND_GUARD, 'browser', 'playwright']
const CODE = /\.[cm]?[jt]sx?$/

function complaint({ name }) {
  if (SKIPPING.includes(name)) return `"${name}" springer tests over. Ret testen, eller slet den.`
  if (REPEATING.includes(name)) return `"${name}" gentager tests, til de lykkes. Fjern det, og find årsagen til fejlen.`
  if (name === UNREADABLE)
    return 'Testens indstillinger kan ikke læses her, så de kan gemme på en gentagelse. Skriv dem direkte i testen.'
  if (SNAPSHOT.test(name))
    return `"${name}" sammenligner med et gemt billede eller en gemt tekst. Skriv, hvad testen forventer.`
  return undefined
}

function parse(file, text) {
  return ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true)
}

/** The names a browser test uses for the test function from fixtures.ts, which may be renamed or extended. */
function testNames(source) {
  const names = new Set(['test', 'it'])
  walk(source, (node) => {
    if (ts.isImportSpecifier(node) && node.propertyName?.text === 'test') names.add(node.name.text)
    if (!ts.isVariableDeclaration(node) || !node.initializer || !ts.isCallExpression(node.initializer)) return
    const callee = node.initializer.expression
    if (ts.isPropertyAccessExpression(callee) && names.has(callee.expression.getText())) names.add(node.name.getText())
  })
  return names
}

/** True when the test stands directly in the file or in describe blocks, so it runs exactly once. */
function runsOnce(call) {
  for (let node = call.parent; node; node = node.parent) {
    if (ts.isIterationStatement(node, false)) return false
    if (ts.isFunctionLike(node)) {
      const user = node.parent
      if (!ts.isCallExpression(user) || !/\bdescribe(\.\w+)*$/.test(user.expression.getText())) return false
    }
  }
  return true
}

function browserTests(source) {
  const names = testNames(source)
  const calls = []
  walk(source, (node) => {
    if (ts.isCallExpression(node) && names.has(node.expression.getText())) calls.push(node)
  })
  return calls
}

function checkBrowserTests(sources) {
  const tests = sources.flatMap((source) => browserTests(source).map((node) => ({ source, node })))
  const repeated = tests
    .filter(({ node }) => !runsOnce(node))
    .map((test) => ({
      ...test,
      message: 'Browsertesten oprettes i en løkke eller en funktion, så antallet ikke kan ses. Skriv den direkte.',
    }))
  const extra = tests.slice(MAX_BROWSER_TESTS).map((test) => ({
    ...test,
    message: `Der er ${tests.length} browsertests, og grænsen er ${MAX_BROWSER_TESTS}. Saml to af dem, eller test det uden browser.`,
  }))
  return [...repeated, ...extra]
}

/** The text of import ... from 'x', export ... from 'x', import('x'), require('x') and the type import('x'). */
function moduleOf(node) {
  if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return node.moduleSpecifier?.text
  if (ts.isExternalModuleReference(node)) return node.expression.text
  if (ts.isImportTypeNode(node)) return node.argument.literal?.text
  const isLoad =
    ts.isCallExpression(node) &&
    (node.expression.kind === ts.SyntaxKind.ImportKeyword || node.expression.getText() === 'require')
  return isLoad ? node.arguments[0]?.text : undefined
}

function mayUseLibrary(source, node) {
  if (source.fileName === GUARD) return ts.isImportDeclaration(node)
  if (!BROWSER_CONFIG.test(source.fileName) || !ts.isImportDeclaration(node)) return false
  const { name, namedBindings } = node.importClause ?? {}
  if (name || !namedBindings || !ts.isNamedImports(namedBindings)) return false
  return namedBindings.elements.every((element) => FOR_CONFIG.includes((element.propertyName ?? element.name).text))
}

function checkLibrary(source) {
  const found = []
  walk(source, (node) => {
    if (!BROWSER_LIBRARY.test(moduleOf(node) ?? '') || mayUseLibrary(source, node)) return
    const message = BROWSER_CONFIG.test(source.fileName)
      ? `Hent kun ${FOR_CONFIG.join(' og ')} fra Playwright her.`
      : `Hent "test" og "expect" fra ${GUARD}. Ellers opdages det ikke, hvis browseren afviser noget, eller der er fejl i konsollen.`
    found.push({ source, node, message })
  })
  return found
}

function forbiddenIn({ fileName }) {
  if (fileName.startsWith(BROWSER_TESTS)) return AROUND_GUARD_IN_TESTS
  return TEST_FILE.test(fileName) || CONFIG_FILE.test(fileName) ? AROUND_GUARD : NO_HEADERS
}

function checkGuard(source) {
  const forbidden = forbiddenIn(source)
  const found = []
  walk(source, (node) => {
    if (!(ts.isIdentifier(node) || ts.isStringLiteralLike(node)) || !forbidden.includes(node.text)) return
    const message = `"${node.text}" går uden om sikkerhedsheaderne eller om vagten i ${GUARD}. Brug page og page.context().newPage().`
    found.push({ source, node, message })
  })
  return found
}

/** What a statement gives to other files. "*" and "default" are not names a browser test may use. */
function exportedNames(statement) {
  if (ts.isExportAssignment(statement)) return ['default']
  if (ts.isExportDeclaration(statement)) {
    const { exportClause } = statement
    return exportClause && ts.isNamedExports(exportClause) ? exportClause.elements.map(({ name }) => name.text) : ['*']
  }
  if (!statement.modifiers?.some(({ kind }) => kind === ts.SyntaxKind.ExportKeyword)) return []
  if (!ts.isVariableStatement(statement)) return [statement.name?.text ?? 'default']
  return statement.declarationList.declarations.map(({ name }) => name.getText())
}

/** Anything else could be Playwright's own test function under another name. */
function checkExports(source) {
  if (source.fileName !== GUARD) return []
  return source.statements
    .filter((statement) => exportedNames(statement).some((name) => !['test', 'expect'].includes(name)))
    .map((node) => ({ source, node, message: `${GUARD} må kun give "test" og "expect" videre.` }))
}

/** The rules here only look in one folder, so Playwright may not find tests anywhere else. */
function checkFolder(source) {
  if (!BROWSER_CONFIG.test(source.fileName)) return []
  const folders = []
  walk(source, (node) => {
    if (ts.isObjectLiteralElementLike(node) && node.name?.text === 'testDir') folders.push(node)
  })
  const isRight = ({ initializer }) =>
    initializer && ts.isStringLiteralLike(initializer) && `${initializer.text}/` === BROWSER_TESTS
  const wrong = folders.length === 0 ? [source] : folders.filter((node) => !isRight(node))
  return wrong.map((node) => ({ source, node, message: "Skriv testDir: 'tests/browser' og ikke andre mapper." }))
}

const asFinding = ({ source, node, message }) => ({
  file: source.fileName,
  line: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1,
  message,
})

/** The texts in a value from a JSON file, however deep they stand. */
const textsIn = (value) => (value && typeof value === 'object' ? Object.values(value).flatMap(textsIn) : [value])

/** A name of our own for Playwright, such as #browser, would not be seen in the files that use it. */
function checkOwnNames(text) {
  return textsIn(JSON.parse(text).imports)
    .filter((target) => BROWSER_LIBRARY.test(target))
    .map((target) => ({
      file: 'package.json',
      line: lineOf(text, text.lastIndexOf(`"${target}"`)),
      message: `Giv ikke ${target} et andet navn under "imports". Så kan kontrollen ikke se, hvor det bruges.`,
    }))
}

async function checkPackage(root, files) {
  if (!files.includes('package.json')) return []
  const text = await readText(root, 'package.json')
  const repeating = [
    ...text.matchAll(/--(retry|retries|repeat-each|pass-with-no-tests|passWithNoTests|update-snapshots)\b/g),
  ].map((match) => ({
    file: 'package.json',
    line: lineOf(text, match.index),
    message: `"${match[0]}" kan få fejlede eller manglende tests til at se grønne ud. Fjern det.`,
  }))
  return [...repeating, ...checkOwnNames(text)]
}

export async function run({ root }) {
  const files = await listFiles(root)
  const all = await Promise.all(
    files.filter((file) => CODE.test(file)).map(async (file) => parse(file, await readText(root, file))),
  )
  const sources = all.filter(({ fileName }) => TEST_FILE.test(fileName) || CONFIG_FILE.test(fileName))
  const forbidden = sources.flatMap((source) =>
    findUses(source, { isConfig: CONFIG_FILE.test(source.fileName) })
      .map((use) => ({ source, node: use.node, message: complaint(use) }))
      .filter(({ message }) => message),
  )
  const browser = sources.filter(({ fileName }) => fileName.startsWith(BROWSER_TESTS))
  const unguarded = [
    ...all.flatMap(checkLibrary),
    ...all.flatMap(checkGuard),
    ...all.flatMap(checkExports),
    ...all.flatMap(checkFolder),
  ]
  const snapshots = files
    .filter((file) => /(^|\/)__snapshots__\/|\.snap$|-snapshots\//.test(file))
    .map((file) => ({
      file,
      message: 'Gemte snapshots bruges ikke. Slet filen, og skriv i testen, hvad den forventer.',
    }))
  return [
    ...[...forbidden, ...unguarded, ...checkBrowserTests(browser)].map(asFinding),
    ...snapshots,
    ...(await checkPackage(root, files)),
  ]
}
