import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { run as harness } from '../../scripts/checks/harness.mjs'
import { createCheckedProject, createProject, removeProjects, runSteps, write } from './project'

afterAll(removeProjects)

const front = (fields: string, body = 'Text.\n') => `---\n${fields}\n---\n\n${body}`
const agent = (name: string, more = 'tools: Read, Grep, Glob') =>
  front(`name: ${name}\ndescription: Looks at the code.\n${more}`)
const skill = (name: string) => front(`name: ${name}\ndescription: Helps.`)
const server = (entry: unknown) => JSON.stringify({ mcpServers: { context7: entry } })
const lines = (count: number) => 'a line\n'.repeat(count)

/** A harness as it should be, so each case only differs in what is wrong with it. */
const sound = {
  'package.json': JSON.stringify({ scripts: { check: 'x', map: 'x' } }),
  '.gitignore': '.cache/\n',
  'src/data/library.ts': 'export const books = []\n',
  'docs/kontroller.md': '# Kontroller\n',
}

type Check = (options: { root: string }) => Promise<{ file: string; line?: number; message: string }[]>

async function findingsIn(root: string) {
  const found = await (harness as Check)({ root })
  return found.map(({ file, line = 0, message }) => [file, line, message].join(' '))
}

const findings = (files: Record<string, string>) => findingsIn(createProject({ ...sound, ...files }))

describe('the harness check', () => {
  it('has nothing to say while there is no harness', async () => {
    expect(await findings({})).toEqual([])
  })

  it('accepts a sound harness', async () => {
    expect(
      await findings({
        'CLAUDE.md': lines(199),
        '.claude/rules/data.md': front(
          'paths:\n  - "src/data/**"\n  - "*.md"\n  - "src/**/*.{ts,vue}"',
          'Read `library.ts`, `src/data/library.ts:1`, `docs/` and run `npm run check -- --all`.\n' +
            'Branches such as `work/shelf` and `origin/main`, the page `/components`, `https://example.com/a.md`,\n' +
            '`src/**/*.ts`, `docs/<name>.md`, `mcp__firebase__*`, `.test.ts` and `.cache/check-full.json` are no files.\n',
        ),
        '.claude/rules/security.md': '# Security\n',
        '.claude/skills/overblik/SKILL.md': skill('overblik'),
        '.claude/skills/overblik/more.md': 'Run `npm run map`.\n',
        '.claude/agents/architect.md': agent('architect', 'tools:\n  - Read\n  - Grep'),
        '.claude/agents/researcher.md': agent('researcher', 'tools: WebSearch, WebFetch, mcp__context7__query-docs'),
        '.claude/settings.json': JSON.stringify({
          $schema: 'https://json.schemastore.org/claude-code-settings.json',
          permissions: { deny: ['Read(./.env)'] },
          hooks: {
            PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: 'node x.mjs', timeout: 10 }] }],
          },
        }),
        '.mcp.json': server({ type: 'http', url: 'https://mcp.context7.com/mcp' }),
      }),
    ).toEqual([])
  })

  it.each<[string, string, string, RegExp]>([
    [
      'an unknown field in an agent',
      '.claude/agents/architect.md',
      agent('architect', 'tools: Read\ntoolz: Edit'),
      /toolz/,
    ],
    [
      'an agent without description',
      '.claude/agents/architect.md',
      front('name: architect\ntools: Read'),
      /description/,
    ],
    ['an agent without tools', '.claude/agents/architect.md', agent('architect', 'model: inherit'), /tools/],
    ['an agent that may edit', '.claude/agents/architect.md', agent('architect', 'tools: Read, Edit'), /Edit/],
    ['an agent that may write', '.claude/agents/architect.md', agent('architect', 'tools: Write'), /Write/],
    ['an agent that starts agents', '.claude/agents/architect.md', agent('architect', 'tools: Agent(x)'), /Agent/],
    [
      'an agent with memory, which gives it Write',
      '.claude/agents/architect.md',
      agent('architect', 'tools: Read\nmemory: project'),
      /memory/,
    ],
    [
      'a researcher that reads files',
      '.claude/agents/researcher.md',
      agent('researcher', 'tools: WebSearch, Read'),
      /Read/,
    ],
    ['a researcher that searches files', '.claude/agents/researcher.md', agent('researcher', 'tools: Grep'), /Grep/],
    ['a researcher that lists files', '.claude/agents/researcher.md', agent('researcher', 'tools: Glob'), /Glob/],
    ['a researcher with a shell', '.claude/agents/researcher.md', agent('researcher', 'tools: Bash'), /Bash/],
    ['an agent named otherwise than its file', '.claude/agents/architect.md', agent('arkitekt'), /arkitekt/],
    ['a skill named otherwise than its folder', '.claude/skills/overblik/SKILL.md', skill('oversigt'), /oversigt/],
    ['a skill without description', '.claude/skills/overblik/SKILL.md', front('name: overblik'), /description/],
    [
      'an unknown field in a skill',
      '.claude/skills/overblik/SKILL.md',
      front('name: overblik\ndescription: x\nallowedTools: Read'),
      /allowedTools/,
    ],
    ['a skill folder without SKILL.md', '.claude/skills/overblik/skill.txt', 'x\n', /SKILL\.md/],
    ['frontmatter that cannot be read', '.claude/skills/overblik/SKILL.md', front('name: [overblik'), /læses/],
    ['frontmatter that is not at the top', '.claude/rules/data.md', `\n${front('paths: "src/**"')}`, /første linje/],
    ['an unknown field in a rule', '.claude/rules/data.md', front('globs: "src/**"'), /globs/],
    ['a pattern that matches no file', '.claude/rules/data.md', front('paths: "src/logic/**"'), /src\/logic/],
    ['a root pattern that only matches deeper', '.claude/rules/data.md', front('paths: "/*.ts"'), /\*\.ts/],
    ['CLAUDE.md of 200 lines', 'CLAUDE.md', lines(200), /200/],
    ['a file that does not exist', 'CLAUDE.md', 'See `docs/flytning.md`.\n', /docs\/flytning\.md/],
    ['a file written in another case', 'CLAUDE.md', 'See `docs/Kontroller.md`.\n', /docs\/Kontroller\.md/],
    ['a bare name that no file has', 'CLAUDE.md', 'See `shelf.ts`.\n', /shelf\.ts/],
    ['an npm script that does not exist', 'CLAUDE.md', '```bash\nnpm run tjek\n```\n', /tjek/],
    ['an unknown setting', '.claude/settings.json', '{ "permisions": {} }', /permisions/],
    ['an unknown permission setting', '.claude/settings.json', '{ "permissions": { "denied": [] } }', /denied/],
    ['an unknown hook event', '.claude/settings.json', '{ "hooks": { "BeforeTool": [] } }', /BeforeTool/],
    [
      'an unknown hook field',
      '.claude/settings.json',
      '{ "hooks": { "Stop": [{ "hooks": [{ "type": "command", "cmd": "x" }] }] } }',
      /cmd/,
    ],
    ['broken JSON', '.claude/settings.json', '{ "permissions": {}, }', /JSON/],
    ['an unknown field in an MCP server', '.mcp.json', server({ command: 'x', cwd: '.' }), /cwd/],
    ['an MCP server started with npx', '.mcp.json', server({ command: 'npx', args: ['-y', 'x@1.0.0'] }), /npx/],
    ['npx behind a shell', '.mcp.json', server({ command: 'sh', args: ['-c', 'npx x'] }), /npx/],
    ['@latest in .mcp.json', '.mcp.json', server({ command: 'x', args: ['pkg@latest'] }), /@latest/],
  ])('refuses %s', async (_, file, content, message) => {
    const found = await findings({ [file]: content })
    expect(found).toHaveLength(1)
    expect(found[0]).toContain(file.replace('skill.txt', 'SKILL.md'))
    expect(found[0]).toMatch(message)
  })

  it('accepts a place that a later plan creates, but only until it is there', async () => {
    const rule = { '.claude/rules/pipeline.md': front('paths: ".github/**"', 'See `.github/workflows/ci.yml`.\n') }
    expect(await findings(rule)).toEqual([])
    const root = createProject({ ...sound, ...rule })
    mkdirSync(join(root, '.github/workflows'), { recursive: true })
    write(root, '.github/workflows/other.yml', 'name: x\n')
    expect(await findingsIn(root)).toEqual([expect.stringContaining('ci.yml')])
  })

  it('is a step of the check, green before the harness exists and red for what is wrong in it', async () => {
    const root = createCheckedProject(sound, ['.claude/rules', '.claude/skills', '.claude/agents'])
    expect((await runSteps(root, 'harness')).step.status).toBe('grøn')
    write(root, '.mcp.json', server({ command: 'npx' }))
    const { status, messages } = await runSteps(root, 'harness')
    expect(status).toBe(1)
    expect(messages).toContain('npx')
  }, 180_000)
})
