// After Claude has changed a file: sets up its layout with Prettier and looks for mistakes with ESLint.
// Both run in this one program, and the compiled code is kept in .cache/, which makes it twice as fast.
//
// Prettier may write the file: the documentation shows it as the ordinary use of this hook, and Edit tells
// Claude when a file has other changes than its own. Claude is told here as well.
//   https://code.claude.com/docs/en/hooks-guide (Auto-format code after edits)
//   https://code.claude.com/docs/en/tools-reference (Edit tool behavior)
import { existsSync } from 'node:fs'
import { readFile, realpath, writeFile } from 'node:fs/promises'
import { enableCompileCache } from 'node:module'
import { isAbsolute, join, relative } from 'node:path'
import { runHook } from './lib/input.mjs'
import { projectRoot } from './lib/paths.mjs'

const MAX_SHOWN = 10
const CODE = /\.([cm]?[jt]s|[jt]sx|vue)$/

/** Returns whether the file was changed. */
async function format(file) {
  const prettier = await import('prettier')
  const ignorePath = ['.gitignore', '.prettierignore'].map((name) => join(projectRoot, name))
  const { ignored, inferredParser } = await prettier.getFileInfo(file, { ignorePath })
  if (ignored || !inferredParser) return false
  const before = await readFile(file, 'utf8')
  const after = await prettier.format(before, { ...(await prettier.resolveConfig(file)), filepath: file })
  // Somebody may have saved the file in the meantime.
  if (after === before || (await readFile(file, 'utf8')) !== before) return false
  await writeFile(file, after)
  return true
}

async function lint(file) {
  const { ESLint } = await import('eslint')
  const eslint = new ESLint({
    cwd: projectRoot,
    overrideConfigFile: join(projectRoot, 'eslint.fast.config.js'),
    allowInlineConfig: false,
  })
  if (await eslint.isPathIgnored(file)) return []
  const results = await eslint.lintFiles([file])
  return results
    .flatMap(({ messages }) => messages)
    .map(({ line, message, ruleId }) => `line ${line ?? 1}: ${message} (${ruleId ?? 'syntax'})`)
}

async function look(file) {
  // ESLint takes the longest to load, so it starts while Prettier works.
  if (CODE.test(file)) import('eslint').catch(() => {})
  try {
    const isFormatted = await format(file)
    return { isFormatted, problems: CODE.test(file) ? await lint(file) : [] }
  } catch (error) {
    // Prettier cannot read a file with a mistake in the syntax, and says where it is.
    if (error.name !== 'SyntaxError') throw error
    return { isFormatted: false, problems: [error.message.split('\n')[0]] }
  }
}

await runHook('after-edit', async ({ tool_input: input }) => {
  const given = input?.file_path
  // Before "npm ci" there is nothing to check with. session-start says that.
  if (!given || !existsSync(given) || !existsSync(join(projectRoot, 'node_modules'))) return undefined
  const file = await realpath(given)
  const name = relative(await realpath(projectRoot), file)
  if (name.startsWith('..') || isAbsolute(name)) return undefined
  // A sketch is free of rules, and saving it costs nothing.
  if (/^src[/\\]sketches[/\\]/.test(name)) return undefined

  enableCompileCache(join(projectRoot, '.cache', 'hooks'))
  const { isFormatted, problems } = await look(file)
  const output = {}
  if (isFormatted) {
    const additionalContext = `Prettier has changed the layout of ${name} after this edit. The content is the same.`
    output.hookSpecificOutput = { hookEventName: 'PostToolUse', additionalContext }
  }
  if (problems.length > 0) {
    const more = problems.length > MAX_SHOWN ? [`... and ${problems.length - MAX_SHOWN} more`] : []
    output.decision = 'block'
    output.reason = [
      `The edit is saved, but ${name} has these mistakes. Fix them in the code, never by switching a rule off:`,
      ...problems.slice(0, MAX_SHOWN),
      ...more,
    ].join('\n')
  }
  return Object.keys(output).length > 0 ? output : undefined
})
