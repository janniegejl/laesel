// No test may be skipped, repeated until it passes, or compared with a stored snapshot.
// At most five browser tests. The files are parsed, so quotes and line breaks make no difference.
import ts from 'typescript'
import { listFiles, readText, lineOf } from '../lib/files.mjs'

const MAX_BROWSER_TESTS = 5
const BROWSER_LIBRARY = '@playwright/test'

const SKIPPING = ['skip', 'only', 'skipIf', 'runIf', 'todo', 'fixme', 'fail', 'fails']
const REPEATING = ['retry', 'retries', 'repeats', 'repeatEach']
const SNAPSHOT = /^(toMatch(Inline|File|Aria)?Snapshot|toThrowErrorMatching(Inline)?Snapshot|toHaveScreenshot)$/

const TEST_FILE = /(^tests\/|\.(test|spec)\.)/
const CONFIG_FILE = /^(vitest|vite|playwright)\.[\w.-]*$/
const CODE = /\.[cm]?[jt]sx?$/

function complaint(name) {
  if (SKIPPING.includes(name)) return `"${name}" springer tests over. Ret testen, eller slet den.`
  if (REPEATING.includes(name)) return `"${name}" gentager tests, til de lykkes. Fjern det, og find årsagen til fejlen.`
  if (SNAPSHOT.test(name))
    return `"${name}" sammenligner med et gemt billede eller en gemt tekst. Skriv, hvad testen forventer.`
  return undefined
}

const isOff = (node) =>
  node?.kind === ts.SyntaxKind.FalseKeyword || (node && ts.isNumericLiteral(node) && node.text === '0')

/** The name a piece of code uses to reach a function or set an option, if it does either. */
function usedName(node) {
  if (ts.isPropertyAccessExpression(node)) return node.name.text
  if (ts.isElementAccessExpression(node) && ts.isStringLiteralLike(node.argumentExpression)) {
    return node.argumentExpression.text
  }
  if (ts.isBindingElement(node) && ts.isObjectBindingPattern(node.parent)) return (node.propertyName ?? node.name).text
  if (ts.isShorthandPropertyAssignment(node)) return node.name.text
  if (ts.isPropertyAssignment(node) && !isOff(node.initializer)) return node.name.text
  return undefined
}

function walk(node, visit) {
  visit(node)
  ts.forEachChild(node, (child) => walk(child, visit))
}

function parse(file, text) {
  return ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true)
}

function findForbidden(source) {
  const found = []
  walk(source, (node) => {
    const message = complaint(usedName(node))
    if (message) found.push({ node, message })
  })
  return found
}

/** The names the file uses for Playwright's test function, which may be renamed or extended. */
function testNames(source) {
  const names = new Set()
  for (const statement of source.statements) {
    if (!ts.isImportDeclaration(statement) || statement.moduleSpecifier.text !== BROWSER_LIBRARY) continue
    const bindings = statement.importClause?.namedBindings
    if (!bindings || !ts.isNamedImports(bindings)) continue
    for (const { name, propertyName } of bindings.elements) {
      if ((propertyName ?? name).text === 'test') names.add(name.text)
    }
  }
  walk(source, (node) => {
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
  // Fixtures in another file can export their own test function, which is then called test or it.
  if (names.size === 0) names.add('test').add('it')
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

const asFinding = ({ source, node, message }) => ({
  file: source.fileName,
  line: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1,
  message,
})

async function checkScripts(root, files) {
  if (!files.includes('package.json')) return []
  const text = await readText(root, 'package.json')
  return [...text.matchAll(/--(retry|retries|repeat-each|pass-with-no-tests|passWithNoTests|update-snapshots)\b/g)].map(
    (match) => ({
      file: 'package.json',
      line: lineOf(text, match.index),
      message: `"${match[0]}" kan få fejlede eller manglende tests til at se grønne ud. Fjern det.`,
    }),
  )
}

export async function run({ root }) {
  const files = await listFiles(root)
  const wanted = files.filter((file) => CODE.test(file) && (TEST_FILE.test(file) || CONFIG_FILE.test(file)))
  const sources = await Promise.all(wanted.map(async (file) => parse(file, await readText(root, file))))
  const forbidden = sources.flatMap((source) => findForbidden(source).map((found) => ({ source, ...found })))
  const browser = sources.filter(
    (source) =>
      source.fileName.startsWith('tests/browser/') ||
      (!CONFIG_FILE.test(source.fileName) && testNames(source).size > 0),
  )
  const snapshots = files
    .filter((file) => /(^|\/)__snapshots__\/|\.snap$|-snapshots\//.test(file))
    .map((file) => ({
      file,
      message: 'Gemte snapshots bruges ikke. Slet filen, og skriv i testen, hvad den forventer.',
    }))
  return [
    ...[...forbidden, ...checkBrowserTests(browser)].map(asFinding),
    ...snapshots,
    ...(await checkScripts(root, files)),
  ]
}
