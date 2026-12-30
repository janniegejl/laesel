// Finds every place that a file of rules mentions, so that a new one cannot be without a test.

const STRINGS_AND_COMMENTS = /'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|\/\/.*|\/\*[^]*?\*\//g
/** After a dot or a slash it is a name. Everywhere else the language only allows it before a path. */
const MATCH_OR_BRACE = /(?<![\w./])match\b|[{}]/g
/** A part of a path such as {uid} or {document=**}. */
const VARIABLE = /\/\s*\{\s*(\w+)\s*(?:=\s*(\*\*)\s*)?\}/g
/** Up to and with the brace that opens the block, when the variables are written <uid> and <document=**>. */
const PATH = /((?:\s*\/\s*[\w.%~<=*>-]+)+)\s*\{/y

/**
 * The paths in the order they stand in, with the places around them: a match stands inside others. A part such
 * as {id} is written <id>. Throws when it does not understand something, and never leaves it out.
 */
export function matchPaths(source: string): string[] {
  // Something has to stand in their place, or the words on each side of them would become one.
  const code = source
    .replace(STRINGS_AND_COMMENTS, (found) => (found.startsWith('/') ? ' ' : '§'))
    // So that the only braces left are those around a block.
    .replace(VARIABLE, (_, name: string, rest?: string) => (rest ? `/<${name}=${rest}>` : `/<${name}>`))
  const paths: string[] = []
  const around: string[] = []
  const problem = (index: number) =>
    new Error(`The test does not understand these rules: ${code.slice(index, index + 80).trim()}`)

  MATCH_OR_BRACE.lastIndex = 0
  for (let found = MATCH_OR_BRACE.exec(code); found; found = MATCH_OR_BRACE.exec(code)) {
    if (found[0] === '{') around.push('')
    else if (found[0] === '}') {
      if (around.pop() === undefined) throw problem(found.index)
    } else {
      PATH.lastIndex = MATCH_OR_BRACE.lastIndex
      const path = PATH.exec(code)?.[1]
      if (!path) throw problem(found.index)
      around.push(path.replace(/\s/g, ''))
      paths.push(around.join(''))
      MATCH_OR_BRACE.lastIndex = PATH.lastIndex
    }
  }
  // A quote that is left belongs to a string that was not understood.
  const rest = code.search(/['"]/)
  if (around.length > 0 || rest >= 0) throw problem(Math.max(rest, 0))
  return paths
}
