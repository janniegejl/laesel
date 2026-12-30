// Which rules belong to which of Claude's tools.
import { refuseCommand } from './commands.mjs'
import { isGitSetting, namesKeyFile } from './paths.mjs'
import { REFUSALS } from './refusals.mjs'
import { checkTool } from './tool-rules.mjs'

const COMMANDS = new Set(['Bash', 'Monitor', 'PowerShell'])
const CHANGES = new Set(['Edit', 'Write', 'NotebookEdit'])

export function findRefusal({ tool_name: tool, tool_input: input, cwd }) {
  if (typeof tool !== 'string') throw new Error('no tool name in the input')
  if (tool.startsWith('mcp__')) {
    // The terminal in the Claude app runs a command like any other.
    const isTerminal = tool.endsWith('__run_in_terminal') && typeof input?.command === 'string'
    return isTerminal ? refuseCommand(input.command, cwd) : checkTool(tool, input)
  }
  if (COMMANDS.has(tool)) {
    if (typeof input?.command === 'string') return refuseCommand(input.command, cwd)
    if (tool === 'Monitor') return undefined
    throw new Error('no command in the input')
  }
  const paths = [input?.file_path, input?.notebook_path, input?.path, input?.glob].filter(Boolean)
  if (paths.some(namesKeyFile)) return REFUSALS.keyFile
  return CHANGES.has(tool) && paths.some(isGitSetting) ? REFUSALS.gitConfig : undefined
}
