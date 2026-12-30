// Before a command runs: lets RTK shorten what a few Git commands print, so a conversation lasts longer.
// It never says anything about whether a command is allowed. The rewritten commands stand among the
// allowed ones in settings.json, because Claude Code compares its rules with the rewritten command.
//
// Only one plain command at a time, and only these. What Claude judges from comes through whole: checks and
// their results, the log of what failed, changes in the code, and what another program reads.
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, relative } from 'node:path'
import { toolPath } from '../../scripts/lib/tools.mjs'
import { runHook } from './lib/input.mjs'
import { projectRoot } from './lib/paths.mjs'
import { parseShell } from './lib/shell.mjs'

const SHORTENED = /^(git (status|log)|gh pr (list|view))( |$)/
// Asks for an exact form, which has to come through as it is.
const EXACT = /^(--json|--jq|-q|--template|-t|--porcelain|-z|--format|--pretty|--output|--web|-w|--watch)(=|$)/

/** A user's own RTK hook does the same for every project. Two rewrites of one command would compete. */
function hasOwnRtk() {
  const folder = process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), '.claude')
  try {
    const { hooks = {} } = JSON.parse(readFileSync(join(folder, 'settings.json'), 'utf8'))
    return (hooks.PreToolUse ?? []).some((group) => group.hooks.some(({ command }) => /\brtk\b/.test(command ?? '')))
  } catch {
    return false
  }
}

function isPlain(found) {
  const [command] = found
  if (found.length !== 1 || !command.isAlone) return false
  const isBare = command.assignments.length === 0 && command.redirects.length === 0 && command.input === undefined
  return isBare && command.words.every(({ parts }) => parts.length === 1 && parts[0].text !== undefined)
}

function rewrite(text) {
  let found
  try {
    found = parseShell(text)
  } catch {
    return undefined
  }
  if (!isPlain(found)) return undefined
  const words = found[0].words.map(({ parts }) => parts[0].text)
  if (!SHORTENED.test(words.join(' ')) || words.some((word) => EXACT.test(word))) return undefined
  const program = toolPath('rtk')
  if (!existsSync(program)) return undefined
  // The short path, as in settings.json. It is the same on every machine.
  return `${relative(projectRoot, program)} ${text.trim()}`
}

await runHook('shorten-output', ({ tool_input: input, cwd }) => {
  if (typeof input?.command !== 'string' || realpathSync(cwd) !== realpathSync(projectRoot)) return undefined
  const command = rewrite(input.command)
  if (!command || hasOwnRtk()) return undefined
  return { hookSpecificOutput: { hookEventName: 'PreToolUse', updatedInput: { ...input, command } } }
})
