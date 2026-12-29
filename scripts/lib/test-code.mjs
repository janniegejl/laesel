// Finds the names a test file uses on the test library, such as "only" in it.only(...).
// The same names on other things are left alone: shelf.retry is just a text.
import ts from 'typescript'

const TEST_FUNCTIONS = ['it', 'test', 'describe', 'suite', 'bench']
const HOOKS = ['beforeEach', 'afterEach', 'beforeAll', 'afterAll', 'aroundEach', 'aroundAll']
const LIBRARIES = ['vitest', '@playwright/test']
const SKIPPING = ['skip', 'only', 'todo', 'fixme', 'fail', 'fails']

export function walk(node, visit) {
  visit(node)
  ts.forEachChild(node, (child) => walk(child, visit))
}

const isOff = (node) => node.kind === ts.SyntaxKind.FalseKeyword || (ts.isNumericLiteral(node) && node.text === '0')

/** "only" for both it.only and it['only']. */
function memberName(node) {
  if (ts.isPropertyAccessExpression(node)) return node.name.text
  if (ts.isElementAccessExpression(node) && ts.isStringLiteralLike(node.argumentExpression)) {
    return node.argumentExpression.text
  }
  return undefined
}

/** it.each([1]).only is the names ['it', 'each', 'only']. Undefined when it does not start with a name. */
function chain(node) {
  if (ts.isIdentifier(node)) return [node.text]
  if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) {
    const before = chain(node.expression)
    return before && [...before, memberName(node) ?? '']
  }
  const isWrapper =
    ts.isCallExpression(node) ||
    ts.isParenthesizedExpression(node) ||
    ts.isAsExpression(node) ||
    ts.isNonNullExpression(node)
  return isWrapper ? chain(node.expression) : undefined
}

/** The names in this file for the library's functions, and for the library as a whole. */
function libraryNames(source) {
  const functions = new Set([...TEST_FUNCTIONS, ...HOOKS])
  const libraries = new Set()
  const startsAtLibrary = (node) => {
    const names = chain(node)
    if (!names) return false
    return functions.has(names[0]) || (libraries.has(names[0]) && functions.has(names[1]))
  }

  for (const statement of source.statements) {
    if (!ts.isImportDeclaration(statement) || !LIBRARIES.includes(statement.moduleSpecifier.text)) continue
    const bindings = statement.importClause?.namedBindings
    if (bindings && ts.isNamespaceImport(bindings)) libraries.add(bindings.name.text)
    if (!bindings || !ts.isNamedImports(bindings)) continue
    for (const { name, propertyName } of bindings.elements) {
      if (functions.has((propertyName ?? name).text)) functions.add(name.text)
    }
  }
  // const journey = test.extend(...), and const other = journey further down.
  walk(source, (node) => {
    if (!ts.isVariableDeclaration(node) || !node.initializer || !ts.isIdentifier(node.name)) return
    if (startsAtLibrary(node.initializer)) functions.add(node.name.text)
  })
  return startsAtLibrary
}

/** The settings in { retry: 2 }, also when the object has a name or is spread into another. */
function settingsIn(node, variables, depth = 0) {
  if (depth > 5) return []
  if (ts.isIdentifier(node)) {
    const value = variables.get(node.text)
    return value ? settingsIn(value, variables, depth + 1) : []
  }
  if (ts.isAsExpression(node) || ts.isSatisfiesExpression(node))
    return settingsIn(node.expression, variables, depth + 1)
  if (!ts.isObjectLiteralExpression(node)) return []
  return node.properties.flatMap((property) => {
    if (ts.isSpreadAssignment(property)) return settingsIn(property.expression, variables, depth + 1)
    if (ts.isPropertyAssignment(property) && isOff(property.initializer)) return []
    return [{ node: property, name: property.name.text }]
  })
}

/** What the test gets handed by the library: ({ skip }) => ..., or (context) => context.skip(). */
function usesOfContext(call) {
  const names = chain(call.expression)
  // The first value in it.each and it.for is the test's own data. Only it.for adds the context.
  if (names.includes('each')) return []
  const own = names.includes('for') ? 1 : 0
  return call.arguments
    .filter((argument) => ts.isArrowFunction(argument) || ts.isFunctionExpression(argument))
    .flatMap((callback) => callback.parameters.slice(own).flatMap(({ name }) => usesOfParameter(name, callback)))
}

function usesOfParameter(name, callback) {
  if (ts.isObjectBindingPattern(name)) return namesTakenOut(name)
  const found = []
  walk(callback, (node) => {
    if (memberName(node) && chain(node)?.[0] === name.getText()) found.push({ node, name: memberName(node) })
  })
  return found
}

const namesTakenOut = (pattern) =>
  pattern.elements.map((element) => ({ node: element, name: (element.propertyName ?? element.name).getText() }))

/** journey.only('works', () => {}) is a test, wherever journey comes from. */
const looksLikeTest = (call) =>
  SKIPPING.includes(memberName(call.expression)) &&
  call.arguments.length > 1 &&
  ts.isStringLiteralLike(call.arguments[0]) &&
  call.arguments.slice(1).some((argument) => ts.isArrowFunction(argument) || ts.isFunctionExpression(argument))

/** In a config file every setting counts, wherever it stands. */
function settingsAnywhere(source) {
  const found = []
  walk(source, (node) => {
    if (ts.isShorthandPropertyAssignment(node)) found.push({ node, name: node.name.text })
    if (ts.isPropertyAssignment(node) && !isOff(node.initializer)) found.push({ node, name: node.name.text })
  })
  return found
}

/** Everything the file uses on the test library, as { node, name }. */
export function findUses(source, { isConfig }) {
  const startsAtLibrary = libraryNames(source)
  const variables = new Map()
  walk(source, (node) => {
    if (ts.isVariableDeclaration(node) && node.initializer) variables.set(node.name.getText(), node.initializer)
  })

  const usesAt = (node) => {
    const name = memberName(node)
    // expect(...).toMatchSnapshot() starts at expect, but has a name that nothing else uses.
    if (name && (startsAtLibrary(node) || /^to[A-Z]/.test(name))) return [{ node, name }]
    if (ts.isVariableDeclaration(node) && ts.isObjectBindingPattern(node.name) && node.initializer) {
      return startsAtLibrary(node.initializer) ? namesTakenOut(node.name) : []
    }
    if (!ts.isCallExpression(node)) return []
    if (startsAtLibrary(node.expression)) {
      return [...node.arguments.flatMap((argument) => settingsIn(argument, variables)), ...usesOfContext(node)]
    }
    if (memberName(node.expression) === 'setConfig') {
      return node.arguments.flatMap((argument) => settingsIn(argument, variables))
    }
    return looksLikeTest(node) ? [{ node: node.expression, name: memberName(node.expression) }] : []
  }

  const uses = isConfig ? settingsAnywhere(source) : []
  walk(source, (node) => uses.push(...usesAt(node)))
  return uses
}
