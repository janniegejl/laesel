// A map of the code, so it can be found without opening many files: npm run map [-- Name]
// It is made from the code each time and never stored, so it cannot be out of date.
import { posix } from 'node:path'
import ts from 'typescript'
import { parse } from 'vue/compiler-sfc'
import { byCode, listFiles, readText } from './lib/files.mjs'
import { projectRoot } from './lib/tools.mjs'

const CODE = /\.(ts|vue)$/
const LAYERS = ['atoms', 'molecules', 'organisms', 'templates', 'pages']
/** Folders where one line about all of them is enough. */
const IN_SHORT = ['texts', 'design']

/** The script of a file. A component's template needs no reading: what it shows, its script imports. */
function scriptOf(file, text) {
  if (!file.endsWith('.vue')) return text
  const { script, scriptSetup } = parse(text).descriptor
  return [script?.content, scriptSetup?.content].filter(Boolean).join('\n')
}

const isTypeOnly = ({ importClause, exportClause, isTypeOnly: isType }) => {
  if (isType || importClause?.phaseModifier === ts.SyntaxKind.TypeKeyword) return true
  if (importClause?.name) return false
  const named = importClause?.namedBindings?.elements ?? exportClause?.elements
  return named !== undefined && named.length > 0 && named.every((element) => element.isTypeOnly)
}

/** Every import of a file, also `export ... from` and import() when it is needed. */
function importsOf(source) {
  const found = []
  const visit = (node) => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) {
      found.push({ specifier: node.moduleSpecifier.text, type: isTypeOnly(node) })
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      const [specifier] = node.arguments
      if (specifier && ts.isStringLiteralLike(specifier)) found.push({ specifier: specifier.text, type: false })
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return found
}

function resolve(from, specifier, files) {
  if (!specifier.startsWith('.')) return undefined
  const path = posix.join(posix.dirname(from), specifier)
  return [path, `${path}.ts`, `${path}/index.ts`].find((candidate) => files.has(candidate))
}

/** The words of the comments in front of a position, without the marks around them. */
const commentAt = (text, position) =>
  (ts.getLeadingCommentRanges(text, position) ?? [])
    .flatMap(({ pos, end }) => text.slice(pos, end).split('\n'))
    .map((line) =>
      line
        .trim()
        .replace(/^(\/\/|\/\*+|\*\/|\*)/, '')
        .replace(/\*\/$/, ''),
    )
    .join(' ')
    .split(/\s+/)
    .filter(Boolean)
    .join(' ')

const isExported = (statement) =>
  ts.canHaveModifiers(statement) &&
  (ts.getModifiers(statement)?.some(({ kind }) => kind === ts.SyntaxKind.ExportKeyword) ?? false)

const exportedNames = (statement) => {
  if (ts.isVariableStatement(statement)) return statement.declarationList.declarations.map((one) => one.name.getText())
  return statement.name ? [statement.name.getText()] : []
}

/**
 * The first sentence of the comment at the top of the file, or else of the one on the export with the file's name.
 * A file without such an export is described by its first commented one. Without a comment: what the file exports.
 */
function about(source, name) {
  const text = source.getFullText()
  const exported = source.statements.filter(isExported)
  const namesake = exported.filter((statement) => exportedNames(statement).includes(name))
  const described = namesake.length > 0 ? namesake : exported
  const comment = [0, ...described.map((statement) => statement.getFullStart())]
    .map((position) => commentAt(text, position))
    .find(Boolean)
  return comment ? comment.split(/(?<=\.)\s/)[0] : exported.flatMap(exportedNames).join(', ')
}

async function read(root) {
  const all = await listFiles(root)
  const wanted = all.filter((file) => /^(src|tests)\//.test(file) && !/^tests\/(fixtures|scripts)\//.test(file))
  const files = new Set(wanted.filter((file) => CODE.test(file)))
  const code = new Map()
  await Promise.all(
    [...files].map(async (file) => {
      const script = scriptOf(file, await readText(root, file))
      const source = ts.createSourceFile(`${file}.ts`, script, ts.ScriptTarget.Latest, true)
      const imports = importsOf(source)
        .map(({ specifier, type }) => ({ to: resolve(file, specifier, files), type }))
        .filter(({ to }) => to)
      code.set(file, { source, imports })
    }),
  )
  const uses = (file) => [...new Set(code.get(file).imports.map(({ to }) => to))].toSorted(byCode)
  const usedBy = (file, { types = true } = {}) =>
    [...code.keys()]
      .filter((other) => code.get(other).imports.some(({ to, type }) => to === file && (types || !type)))
      .toSorted(byCode)
  return {
    code,
    uses,
    usedBy,
    sources: [...code.keys()].filter((file) => /^src\/(?!sketches\/)/.test(file)).toSorted(byCode),
  }
}

const baseName = (file) => posix.basename(file).replace(CODE, '')
/** Short, but never two of a kind: a component by its name, the rest with its folder. */
const short = (file) => {
  if (file.startsWith('src/components/')) return baseName(file)
  return file.replace(/^src\/|\.ts$/g, '')
}
const list = (files) => files.map(short).join(', ') || '-'

/** The routes in src/router.ts, with the constants for the paths looked up where they are imported from. */
function routes({ code }) {
  const router = 'src/router.ts'
  if (!code.has(router)) return []
  const { source } = code.get(router)
  const files = new Set(code.keys())
  const imported = new Map()
  for (const statement of source.statements.filter(ts.isImportDeclaration)) {
    const to = resolve(router, statement.moduleSpecifier.text, files)
    const { name, namedBindings } = statement.importClause ?? {}
    if (name) imported.set(name.text, to)
    for (const element of namedBindings?.elements ?? []) imported.set(element.name.text, to)
  }

  const pathOf = (value) => {
    if (ts.isStringLiteralLike(value)) return value.text
    const from = code.get(imported.get(value.getText()))
    const declarations = from?.source.statements.filter(ts.isVariableStatement) ?? []
    const constant = declarations
      .flatMap((statement) => [...statement.declarationList.declarations])
      .find((one) => one.name.getText() === value.getText())
    return constant?.initializer?.text ?? value.getText()
  }
  const componentOf = (value) => {
    if (ts.isIdentifier(value)) return imported.get(value.text)
    const [lazy] = importsOf(value)
    return lazy && resolve(router, lazy.specifier, files)
  }

  const found = []
  const visit = (node, isConditional) => {
    if (ts.isObjectLiteralExpression(node)) {
      const value = (name) => node.properties.find((one) => one.name?.getText() === name)?.initializer
      const [path, component] = [value('path'), value('component')]
      const page = component && componentOf(component)
      if (path && page) found.push({ path: pathOf(path), page, isConditional })
    }
    ts.forEachChild(node, (child) => visit(child, isConditional || ts.isIfStatement(node)))
  }
  visit(source, false)
  return found
}

function overview(project) {
  const { code, uses, usedBy, sources } = project
  const lines = ['# Map of the code', '', 'One piece in full: `npm run map -- Name`']
  const section = (title, rows) => {
    if (rows.length > 0) lines.push(`## ${title}`, ...rows)
  }
  const inFolder = (folder) => sources.filter((file) => file.startsWith(`${folder}/`))

  section(
    'Pages (route, page: what it uses; texts and design left out)',
    routes(project).map(({ path, page, isConditional }) => {
      const used = uses(page).filter((file) => !IN_SHORT.some((folder) => file.startsWith(`src/${folder}/`)))
      return `- \`${path}\` ${short(page)}${isConditional ? ' (not always there)' : ''}: ${list(used)}`
    }),
  )
  for (const layer of LAYERS) {
    section(
      `Components, ${layer} (used by)`,
      inFolder(`src/components/${layer}`).map((file) => {
        const users = usedBy(file).filter((user) => !user.startsWith('tests/'))
        return `- ${baseName(file)}: ${list(users)}`
      }),
    )
  }
  for (const folder of ['composables', 'logic']) {
    section(
      folder,
      inFolder(`src/${folder}`).map((file) => `- ${baseName(file)}: ${about(code.get(file).source, baseName(file))}`),
    )
  }
  section(
    'data (what it is, and which files call it)',
    inFolder('src/data').map((file) => {
      const callers = usedBy(file, { types: false }).filter((other) => other.startsWith('src/'))
      return `- ${baseName(file)}: ${about(code.get(file).source, baseName(file))} | called by: ${list(callers)}`
    }),
  )
  const namesIn = (folder) => inFolder(folder).map((file) => posix.basename(file))
  section(
    'In short',
    IN_SHORT.map((folder) => `src/${folder}`)
      .filter((folder) => inFolder(folder).length > 0)
      .map((folder) => `- ${folder}/: ${namesIn(folder).join(', ')}`),
  )
  return lines.join('\n')
}

/** The tests that import the file, or else the ones that import something that uses it, however far away. */
function testsOf(file, { usedBy }) {
  let level = [file]
  const seen = new Set(level)
  while (level.length > 0) {
    const users = level.flatMap((one) => usedBy(one))
    const tests = [...new Set(users.filter((user) => user.startsWith('tests/')))].toSorted(byCode)
    if (tests.length > 0) return { tests, isDirect: level[0] === file }
    level = users.filter((user) => !seen.has(user))
    level.forEach((user) => seen.add(user))
  }
  return { tests: [], isDirect: true }
}

function piece(file, project) {
  const { code, uses, usedBy } = project
  const { tests, isDirect } = testsOf(file, project)
  const users = usedBy(file).filter((user) => !user.startsWith('tests/'))
  const reached = isDirect ? '' : ' (none of its own; these reach it through its users)'
  return [
    `# ${baseName(file)}`,
    file,
    about(code.get(file).source, baseName(file)),
    `uses: ${uses(file).join(', ') || '-'}`,
    `used by: ${users.join(', ') || '-'}`,
    `tests${reached}: ${tests.join(', ') || '-'}`,
  ]
    .filter(Boolean)
    .join('\n')
}

/** By name or by path. The same case is preferred, since BookForm.vue and logic/bookForm.ts both exist. */
function find(wanted, { sources }) {
  const names = (file) => [baseName(file), file, file.replace(CODE, ''), short(file)]
  const exact = sources.filter((file) => names(file).includes(wanted))
  if (exact.length > 0) return exact
  return sources.filter((file) => names(file).some((name) => name.toLowerCase() === wanted.toLowerCase()))
}

const project = await read(projectRoot)
const wanted = process.argv[2]
if (wanted === undefined) {
  console.log(overview(project))
} else {
  const found = find(wanted, project)
  if (found.length === 0) {
    console.error(`Der er intet i src/, som hedder ${wanted}. Kør "npm run map" for at se navnene.`)
    process.exitCode = 1
  }
  console.log(found.map((file) => piece(file, project)).join('\n\n'))
}
