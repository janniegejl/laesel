// Finds the names a test file uses on the test library, such as "only" in it.only(...).
// The same names on other things are left alone: shelf.retry is just a text.
import ts from 'typescript'

const TEST_FUNCTIONS = ['it', 'test', 'describe', 'suite', 'bench']
const HOOKS = ['beforeEach', 'afterEach', 'beforeAll', 'afterAll', 'aroundEach', 'aroundAll']
const LIBRARIES = ['vitest', '@playwright/test']
// Also names from other files that are used like a test: journey('works', () => {}) or journey.describe(...).
const MEMBERS_OF_TESTS = ['describe', 'step', 'use', 'extend', 'each', 'for', 'concurrent', 'sequential']
/** The name of a use whose settings stand in another file, so nobody can see them here. */
export const UNREADABLE = 'unreadable settings'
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

const isFunction = (node) => ts.isArrowFunction(node) || ts.isFunctionExpression(node)
const isNamedTest = ({ arguments: given }) =>
  given.length > 1 && ts.isStringLiteralLike(given[0]) && given.slice(1).some(isFunction)

/** Names from a shared test file that this file uses as test functions. The app's own code is not one. */
function sharedTestFunctions(source) {
  const imported = new Set()
  for (const statement of source.statements) {
    if (!ts.isImportDeclaration(statement) || !/^\.(?!.*\/src\/)/.test(statement.moduleSpecifier.text)) continue
    const { name, namedBindings } = statement.importClause ?? {}
    if (name) imported.add(name.text)
    if (namedBindings && ts.isNamedImports(namedBindings)) {
      namedBindings.elements.forEach((element) => imported.add(element.name.text))
    }
  }
  const used = new Set()
  walk(source, (node) => {
    if (!ts.isCallExpression(node)) return
    const [first, second] = chain(node.expression) ?? []
    if (!imported.has(first)) return
    if (second === undefined ? isNamedTest(node) : MEMBERS_OF_TESTS.includes(second)) used.add(first)
  })
  return used
}

/** The names in this file for the library's functions, and for the library as a whole. */
function libraryNames(source) {
  const functions = new Set([...TEST_FUNCTIONS, ...HOOKS, ...sharedTestFunctions(source)])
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

/** A name in brackets, as in { ['retry']: 2 }, can be anything. */
const nameOf = ({ name }) => name.text ?? UNREADABLE

/** The settings in { retry: 2 }, also when the object has a name or is spread into another. */
function settingsIn(node, variables, depth = 0) {
  const unreadable = [{ node, name: UNREADABLE }]
  if (depth > 5) return unreadable
  if (ts.isIdentifier(node)) {
    const value = variables.get(node.text)
    return value ? settingsIn(value, variables, depth + 1) : unreadable
  }
  if (ts.isAsExpression(node) || ts.isSatisfiesExpression(node))
    return settingsIn(node.expression, variables, depth + 1)
  if (!ts.isObjectLiteralExpression(node)) return unreadable
  return node.properties.flatMap((property) => {
    if (ts.isSpreadAssignment(property)) return settingsIn(property.expression, variables, depth + 1)
    if (ts.isPropertyAssignment(property) && isOff(property.initializer)) return []
    return [{ node: property, name: nameOf(property) }]
  })
}

/** 10_000, 10 * 1000, or a name for one of them. */
function isNumber(node, variables, depth = 0) {
  if (depth > 5) return false
  if (ts.isIdentifier(node)) {
    const value = variables.get(node.text)
    return value !== undefined && isNumber(value, variables, depth + 1)
  }
  if (ts.isBinaryExpression(node)) return [node.left, node.right].every((side) => isNumber(side, variables, depth + 1))
  return ts.isNumericLiteral(node)
}

/**
 * The settings of a call to the library. An object is always read. Something else is only settings
 * where they belong: in it('name', settings, function) and in describe.configure(settings).
 * In it('name', function, 10_000) the second is the test itself.
 */
function settingsOf(call, variables) {
  const { arguments: given } = call
  const isConfigure = memberName(call.expression) === 'configure'
  const hasSettings = given.length > 2 && !isNumber(given.at(-1), variables)
  return given.flatMap((argument, index) => {
    // it(...values) can hold settings that cannot be seen here.
    if (ts.isSpreadElement(argument)) return [{ node: argument, name: UNREADABLE }]
    const belongs = isConfigure || (index === 1 && hasSettings)
    const isSettings = ts.isObjectLiteralExpression(argument) || (belongs && !isFunction(argument))
    return isSettings ? settingsIn(argument, variables) : []
  })
}

/** What the test gets handed by the library: ({ skip }) => ..., or (context) => context.skip(). */
function usesOfContext(call) {
  const names = chain(call.expression)
  // The first value in it.each and it.for is the test's own data. Only it.for adds the context.
  if (names.includes('each')) return []
  const own = names.includes('for') ? 1 : 0
  return call.arguments
    .filter(isFunction)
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
const looksLikeTest = (call) => SKIPPING.includes(memberName(call.expression)) && isNamedTest(call)

/** In a config file every setting counts, wherever it stands. */
function settingsAnywhere(source) {
  const found = []
  walk(source, (node) => {
    if (ts.isShorthandPropertyAssignment(node)) found.push({ node, name: node.name.text })
    if (ts.isPropertyAssignment(node) && !isOff(node.initializer)) found.push({ node, name: nameOf(node) })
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
      return [...settingsOf(node, variables), ...usesOfContext(node)]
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
