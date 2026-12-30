// What Claude is given to work with: CLAUDE.md, .claude/ and .mcp.json. Claude Code says nothing about a
// field it does not know, a pattern that matches nothing or a file that is gone, so this does.
// While none of it exists there is nothing to find.
//
// The allowed fields were looked up in Claude Code's official documentation on 2026-12-30:
//   agents    https://code.claude.com/docs/en/sub-agents
//   skills    https://code.claude.com/docs/en/skills
//   rules     https://code.claude.com/docs/en/memory
//   settings  https://code.claude.com/docs/en/settings-reference
//   hooks     https://code.claude.com/docs/en/hooks
//   .mcp.json https://code.claude.com/docs/en/mcp
// A field that Claude Code gets later is added here, with a new date.
import { existsSync } from 'node:fs'
import { join, matchesGlob, posix } from 'node:path'
import { parse as parseYaml } from 'yaml'
import { lineOf, listFiles, readText } from '../lib/files.mjs'
import { runCommand } from '../lib/run-command.mjs'
import { NOT_CREATED_YET } from '../lib/step-tools.mjs'

const words = (text) => text.trim().split(/\s+/)

const AGENT_FIELDS = words(`name description tools disallowedTools model permissionMode maxTurns autoCompactWindow
  skills mcpServers hooks memory background omitClaudeMd effort isolation color initialPrompt experimental`)
const SKILL_FIELDS = words(`name description when_to_use argument-hint arguments disable-model-invocation
  user-invocable allowed-tools disallowed-tools model effort context agent background hooks paths shell metadata
  license compatibility`)
const RULE_FIELDS = ['paths']

/** By the group they stand in; '' is the top of the file. Other groups are not looked into. */
const SETTINGS = {
  '': words(`$schema advisorModel agent agentPushNotifEnabled allowAllClaudeAiMcps allowClaudeInChromeWithManagedMcp
    allowedAdminConsoleOrgUUIDs allowedChannelPlugins allowedHttpHookUrls allowedMcpServers allowedProviders
    allowManagedHooksOnly allowManagedMcpServersOnly allowManagedPermissionRulesOnly
    allowMobileSimulatorToolsOutsideSandbox allowNestedModelAccessUnderForceLogin alwaysThinkingEnabled apiKeyHelper
    askUserQuestionTimeout appendPlugins attribution attributionProject attributionProjectPolicy autoCompactEnabled
    autoCompactWindow autoContinueAtUsageLimit autoMemoryDirectory autoMemoryEnabled autoMode autoScrollEnabled
    autoUpdatesChannel availableModels availableModelsMatch awaySummaryEnabled awsAuthRefresh awsCredentialExport
    axScreenReader bashEditDiffEnabled bashOutputMaxChars blockedMarketplaces browserExternalPageTools channelsEnabled
    claudeMd claudeMdExcludes cleanupPeriodDays companyAnnouncements crossSessionInbound customHeadersHelper
    defaultShell deniedMcpServers deniedModels desktopMcpServersListScope desktopSessionCleanupPeriodDays dialogExpiry
    disableAgentView disableAllHooks disableArtifact disableAutoMode disableBrowserExternalNavigation
    disableBundledSkills disableClaudeAiConnectors disableCommandPluginSources disableDeepLinkRegistration
    disableDesktopLocalSessions disableDirectMcpSkills disabledMcpjsonServers disableMobileSimulatorTools
    disableRemoteControl disableRemotePreviewScripts disableSideloadFlags disableSkillShellExecution
    disableWindowsBashCommandSplit disableWorkflows editorMode effortLevel emojiCompletionEnabled
    enableAllProjectMcpServers enableArtifact enabledMcpjsonServers enabledPlugins enableWorkflows
    enforceAnthropicSignIn enforceAvailableModels env extraKnownMarketplaces fallbackModel fastMode
    fastModePerSessionOptIn feedbackDrafts feedbackSurveyRate fileCheckpointingEnabled fileSuggestion
    footerLinksRegexes forceLoginGatewayUrl forceLoginMethod forceLoginOrgUUID forceRemoteSettingsRefresh
    gatewayInternalNetworks gcpAuthRefresh hooks httpHookAllowedEnvVars idleCompaction includeCoAuthoredBy
    includeGitInstructions inferenceIdpOidc inputNeededNotifEnabled isolatePeerMachines keybindingFlavor language
    managedMcpServers managedSourcesBehavior maxEffortLevel maxProseWidth minimumVersion model modelOverrides
    modelPicker modelPricing modelSettings otelHeadersHelper outputStyle parentSettingsBehavior permissions
    plansDirectory pluginConfigs pluginSuggestionMarketplaces pluginTrustMessage policyHelper
    precomputeCompactionEnabled preferredNotifChannel prefersReducedMotion prependPlugins processWrapper promptCacheTtl
    promptSuggestionEnabled prUrlTemplate remote remoteControlAtStartup requiredMaximumVersion requiredMinimumVersion
    respectGitignore respondToBashCommands sandbox showClearContextOnPlanAccept showThinkingSummaries showTurnDuration
    skillListingBudgetFraction skillListingMaxDescChars skillOverrides skipAutoPermissionPrompt
    skipDangerousModePermissionPrompt skipWebFetchPreflight spellcheck spinnerTipsEnabled spinnerTipsOverride
    spinnerVerbs sshConfigs sshHostAllowlist sshHostCommands statusLine strictKnownMarketplaces
    strictPluginOnlyCustomization subagentPromptCacheTtl switchModelsOnFlag syncClaudeAiPlugins syncClaudeAiSkills
    syntaxHighlightingDisabled taskOutputMaxChars teammateMode terminalProgressBarEnabled terminalTitleFromRename theme
    timeFormat timeZone tui ultracode useAutoModeDuringPlan verbose viewMode vimInsertModeRemaps voice voiceEnabled
    wheelScrollAccelerationEnabled workflowKeywordTriggerEnabled workflowSizeGuideline worktree
    wslInheritsWindowsSettings`),
  attribution: words('commit pr sessionUrl'),
  permissions: words(`additionalDirectories allow ask blockReadsOutsideWorkingDirectories
    blockWritesOutsideWorkingDirectories defaultMode deny denyInsteadOfPrompting disableBypassPermissionsMode`),
  sandbox: words(`allowAppleEvents allowNestedUserNamespaces allowNewRepositories allowUnsandboxedCommands
    autoAllowBashIfSandboxed bwrapPath credentials enabled enableWeakerNestedSandbox enableWeakerNetworkIsolation
    excludedCommands failIfUnavailable filesystem ignoreViolations network ripgrep socatPath`),
  worktree: words('baseRef bgIsolation location sparsePaths symlinkDirectories'),
}

const HOOK_EVENTS = words(`SessionStart Setup SessionEnd UserPromptSubmit UserPromptExpansion PreSkillShellCommand
  PreToolUse PermissionRequest PermissionDenied PostToolUse PostToolUseFailure PostToolBatch Notification
  MessageDisplay SubagentStart SubagentStop TaskCreated TaskCompleted Stop StopFailure Interrupt TeammateIdle
  InstructionsLoaded ConfigChange CwdChanged DirectoryAdded FileChanged WorktreeCreate WorktreeRemove PreCompact
  PostCompact PreModelSwitch PostModelSwitch Elicitation ElicitationResult`)
const COMMON_HOOK_FIELDS = words('type if timeout statusMessage once')
const HOOK_FIELDS = {
  command: words('command args async asyncRewake shell onFailure'),
  http: words('url headers allowedEnvVars onFailure'),
  mcp_tool: words('server tool input onFailure'),
  prompt: words('prompt model'),
  agent: words('prompt model'),
}

const REMOTE_FIELDS = words('type url headers headersHelper timeout alwaysLoad oauth discoveryCache')
const SERVER_FIELDS = {
  stdio: words('type command args env timeout alwaysLoad'),
  http: REMOTE_FIELDS,
  'streamable-http': REMOTE_FIELDS,
  sse: REMOTE_FIELDS,
  ws: words('type url headers headersHelper timeout alwaysLoad'),
}
const OAUTH_FIELDS = words('clientId callbackPort scopes authServerMetadataUrl')

// Every agent only reads. Only the researcher goes on the net, and it does not see the project.
const READING = /^(Read|Grep|Glob)$/
const RESEARCHING = /^(WebSearch|WebFetch|mcp__context7(__[\w*-]+)?)$/

const MAX_LINES = 200

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value)

const unknownFields = (value, allowed, what) =>
  Object.keys(value)
    .filter((name) => !allowed.includes(name))
    .map((name) => ({
      key: name,
      message: `Ukendt felt ${name} i ${what}. Claude Code overser det uden at sige noget.`,
    }))

/** Hooks look the same in settings.json and in the frontmatter of a skill or an agent. */
function checkHooks(hooks) {
  if (!isObject(hooks)) return [{ key: 'hooks', message: 'hooks skal være et objekt med et navn pr. hændelse.' }]
  return Object.entries(hooks).flatMap(([event, groups]) => {
    if (!HOOK_EVENTS.includes(event)) return [{ key: event, message: `Ukendt hændelse ${event} i hooks.` }]
    if (!Array.isArray(groups) || !groups.every((group) => isObject(group) && Array.isArray(group.hooks))) {
      return [{ key: event, message: `${event} skal være en liste af grupper, hver med listen hooks.` }]
    }
    return groups.flatMap((group) => [
      ...unknownFields(group, ['matcher', 'hooks'], `en gruppe under ${event}`),
      ...group.hooks.flatMap((hook) => {
        const fields = HOOK_FIELDS[hook?.type]
        if (!fields) return [{ key: event, message: `En hook under ${event} har ingen kendt type.` }]
        return unknownFields(hook, [...COMMON_HOOK_FIELDS, ...fields], `en hook under ${event}`)
      }),
    ])
  })
}

/** The fields between the --- lines, or what is wrong with them. A rule may have none. */
function frontmatter(text) {
  if (!text.startsWith('---')) {
    return text.trimStart().startsWith('---')
      ? { problem: 'Felterne mellem --- skal begynde på filens første linje, ellers læses de ikke.' }
      : {}
  }
  const block = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(\r?\n|$)/.exec(text)
  if (!block) return { problem: 'Felterne kan ikke læses: der mangler en linje med --- efter dem.' }
  try {
    const fields = parseYaml(block[1]) ?? {}
    if (isObject(fields)) return { fields }
    return { problem: 'Felterne mellem --- kan ikke læses som navn og værdi.' }
  } catch (error) {
    return { problem: `Felterne mellem --- kan ikke læses: ${error.message.split('\n')[0]}` }
  }
}

/** Where in the file a field or a value stands, for the finding. */
function found(file, text, { key, message }) {
  const at = key === undefined ? -1 : text.indexOf(key)
  return { file, ...(at >= 0 && { line: lineOf(text, at) }), message }
}

/** A list, or one text with commas. A comma inside (a,b) or {a,b} belongs to the entry. */
function entries(value) {
  if (Array.isArray(value)) return value.map((entry) => String(entry).trim()).filter(Boolean)
  const found = ['']
  let depth = 0
  for (const letter of String(value)) {
    if (letter === '(' || letter === '{') depth += 1
    if (letter === ')' || letter === '}') depth -= 1
    if (letter === ',' && depth === 0) found.push('')
    else found[found.length - 1] += letter
  }
  return found.map((entry) => entry.trim()).filter(Boolean)
}

function checkDescribed(fields, { expected, place, allowed, what }) {
  const problems = unknownFields(fields, allowed, what)
  if (typeof fields.description !== 'string' || !fields.description.trim()) {
    problems.push({ message: `Der mangler description. Den afgør, hvornår Claude bruger ${what}.` })
  }
  if (fields.name !== undefined && fields.name !== expected) {
    problems.push({
      key: 'name',
      message: `name er ${fields.name}, men ${place} hedder ${expected}. Brug samme navn.`,
    })
  }
  if (fields.hooks !== undefined) problems.push(...checkHooks(fields.hooks))
  return problems
}

function checkAgent(file, fields) {
  const name = posix.basename(file, '.md')
  const problems = checkDescribed(fields, { expected: name, place: 'filen', allowed: AGENT_FIELDS, what: 'agenten' })
  if (fields.name === undefined) problems.push({ message: 'Der mangler name, så Claude Code overser filen.' })
  const allowed = name === 'researcher' ? RESEARCHING : READING
  const may = name === 'researcher' ? 'WebSearch, WebFetch og Context7' : 'Read, Grep og Glob'
  if (fields.tools === undefined) {
    problems.push({ message: `Der mangler tools, så agenten får alle værktøjer. Skriv højst ${may}.` })
  } else {
    for (const tool of entries(fields.tools).filter((tool) => !allowed.test(tool))) {
      problems.push({ key: tool, message: `Agenten må ikke have værktøjet ${tool}. Den må højst have ${may}.` })
    }
  }
  if (fields.memory !== undefined) {
    problems.push({ key: 'memory', message: 'memory giver agenten Write og Edit. Fjern feltet.' })
  }
  return problems
}

const checkSkill = (file, fields) =>
  checkDescribed(fields, {
    expected: posix.basename(posix.dirname(file)),
    place: 'mappen',
    allowed: SKILL_FIELDS,
    what: 'færdigheden',
  })

/** A pattern as Claude Code reads it: without a / it matches at any depth, and a first / means only the top. */
const asGlob = (pattern) => {
  if (pattern.startsWith('/')) return pattern.slice(1)
  return pattern.includes('/') ? pattern.replace(/^\.\//, '') : `**/${pattern}`
}

const isUnder = (path, folder) => path === folder || path.startsWith(`${folder}/`)

/** A place that a later plan creates: see NOT_CREATED_YET. */
const isNotCreatedYet = (root, path) =>
  NOT_CREATED_YET.filter((folder) => !existsSync(join(root, folder))).some(
    (folder) => isUnder(path, folder) || (isUnder(folder, path) && !existsSync(join(root, path))),
  )

/** The folders in front of the first part with a wildcard. */
const fixedFolder = (glob) => {
  const parts = glob.split('/').filter(Boolean)
  const wildcard = parts.findIndex((part) => /[*?{[]/.test(part))
  return (wildcard < 0 ? parts : parts.slice(0, wildcard)).join('/')
}

function checkRule(fields, { root, files }) {
  const problems = unknownFields(fields, RULE_FIELDS, 'reglen')
  if (fields.paths === undefined) return problems
  for (const pattern of entries(fields.paths)) {
    const glob = asGlob(pattern)
    const fixed = fixedFolder(glob)
    if (files.some((file) => matchesGlob(file, glob)) || (fixed && isNotCreatedYet(root, fixed))) continue
    problems.push({ key: pattern, message: `Mønsteret ${pattern} i paths passer ikke på nogen fil.` })
  }
  return problems
}

const TOP_FOLDERS = words(
  'src tests scripts docs eslint public privat node_modules .claude .github .githooks .tools .cache',
)
const EXTENSION = /\.(md|ts|mjs|cjs|js|json|vue|css|html|rules|toml|ya?ml|sh)$/
/** A kind of file rather than a file: .ts, .test.ts */
const ONLY_EXTENSION = /^\.(test\.|spec\.|d\.)?[a-z]+$/

/** The word as a path, if it is meant as one. */
function asPath(word) {
  if (/:\/\/|[*{}<>$…=|()]|^[/~@-]|^mcp__/.test(word)) return undefined
  // Without a line number, a heading or the punctuation of the sentence.
  let [path] = word.replace(/^\.\//, '').split(/[:#]/)
  while (path.endsWith('.') || path.endsWith(',') || path.endsWith(';')) path = path.slice(0, -1)
  const [first, ...rest] = path.split('/')
  const isInProject = rest.length > 0 && (TOP_FOLDERS.includes(first) || first === '..')
  return isInProject || (EXTENSION.test(path) && !ONLY_EXTENSION.test(path)) ? path : undefined
}

/** Every file and npm script a document mentions between backticks. */
function mentions(text) {
  const paths = []
  const scripts = []
  let fence
  const readCommand = (command, line) => {
    for (const [, run, test] of command.matchAll(/\bnpm (?:run(?:-script)? +([\w:.-]+)|(test)\b)/g)) {
      scripts.push({ name: run ?? test, line })
    }
  }
  text.split('\n').forEach((content, index) => {
    const line = index + 1
    const mark = /^\s*(`{3,}|~{3,})/.exec(content)?.[1]
    if (mark && !fence) fence = mark
    else if (mark?.startsWith(fence)) fence = undefined
    // Blocks show commands and examples, where a file name often is one that is yet to be made.
    else if (fence) readCommand(content, line)
    else {
      for (const [, inline] of content.matchAll(/`([^`]+)`/g)) {
        readCommand(inline, line)
        for (const path of inline.split(/\s+/).map(asPath).filter(Boolean)) paths.push({ path, line })
      }
    }
  })
  return { paths, scripts }
}

async function ignored(root, paths) {
  const inside = paths.filter((path) => !path.startsWith('..'))
  if (inside.length === 0) return new Set()
  // It ends with 1 when none of them is ignored.
  const { stdout } = await runCommand('git', ['check-ignore', '--', ...inside], { cwd: root, timeout: 60_000 })
  return new Set(stdout.split('\n').filter(Boolean))
}

async function checkMentions(document, text, { root, files, scripts }) {
  const { paths, scripts: called } = mentions(text)
  // Not by asking the file system: a Mac finds docs/Guide.md as docs/guide.md, and GitHub does not.
  const isThere = (path) => {
    // Beside the document, as a skill refers to its own files, or from the top of the project.
    const places = [path, posix.join(posix.dirname(document), path)].map((place) => place.replace(/\/$/, ''))
    if (files.some((file) => places.some((place) => isUnder(file, place)))) return true
    return !path.includes('/') && files.some((file) => posix.basename(file) === path)
  }
  const missing = paths.filter(({ path }) => !isThere(path) && !isNotCreatedYet(root, path.replace(/\/$/, '')))
  const isIgnored = await ignored(
    root,
    missing.map(({ path }) => path),
  )
  return [
    ...missing
      .filter(({ path }) => !isIgnored.has(path))
      .map(({ path, line }) => ({
        file: document,
        line,
        message: `${path} findes ikke. Ret navnet, eller lav filen.`,
      })),
    ...called
      .filter(({ name }) => !scripts.includes(name))
      .map(({ name, line }) => ({ file: document, line, message: `package.json har intet script ${name}.` })),
  ]
}

async function checkDocument(file, context) {
  const text = await readText(context.root, file)
  const mentioned = await checkMentions(file, text, context)
  if (file === 'CLAUDE.md') {
    const count = text.replace(/\n$/, '').split('\n').length
    if (count < MAX_LINES) return mentioned
    const message = `CLAUDE.md er ${count} linjer. Den skal være under ${MAX_LINES}: flyt noget til .claude/rules/.`
    return [...mentioned, { file, message }]
  }

  const isAgent = file.startsWith('.claude/agents/')
  const isSkill = /^\.claude\/skills\/[^/]+\/SKILL\.md$/.test(file)
  const isRule = file.startsWith('.claude/rules/')
  if (!isAgent && !isSkill && !isRule) return mentioned

  const { fields, problem } = frontmatter(text)
  if (problem) return [...mentioned, { file, line: 1, message: problem }]
  let problems
  if (isRule) problems = checkRule(fields ?? {}, context)
  else problems = (isAgent ? checkAgent : checkSkill)(file, fields ?? {})
  return [...mentioned, ...problems.map((one) => found(file, text, one))]
}

async function readJson(root, file) {
  const text = await readText(root, file)
  try {
    const value = JSON.parse(text)
    if (isObject(value)) return { text, value }
  } catch (error) {
    return { text, problem: { file, message: `Filen er ikke gyldig JSON: ${error.message}` } }
  }
  return { text, problem: { file, message: 'Filen er ikke gyldig JSON med et objekt yderst.' } }
}

function settingsProblems(settings) {
  const problems = unknownFields(settings, SETTINGS[''], 'settings.json')
  for (const [group, allowed] of Object.entries(SETTINGS)) {
    if (group && isObject(settings[group])) problems.push(...unknownFields(settings[group], allowed, group))
  }
  if (settings.hooks !== undefined) problems.push(...checkHooks(settings.hooks))
  return problems
}

function serverProblems(name, server) {
  const fields = SERVER_FIELDS[server?.type ?? 'stdio']
  if (!isObject(server) || !fields) return [{ key: name, message: `Serveren ${name} har ingen kendt type.` }]
  const problems = unknownFields(server, fields, `serveren ${name}`)
  if (isObject(server.oauth)) problems.push(...unknownFields(server.oauth, OAUTH_FIELDS, `oauth for ${name}`))
  const command = [server.command ?? '', ...(server.args ?? [])].join(' ')
  if (/(^|[\s/;&|])npx(\s|$)/.test(command)) {
    problems.push({
      key: 'npx',
      message: `Serveren ${name} startes med npx, som henter kode, hver gang den starter. Brug en låst version.`,
    })
  }
  if (JSON.stringify(server).includes('@latest')) {
    problems.push({ key: '@latest', message: `Serveren ${name} bruger @latest. Lås versionen.` })
  }
  return problems
}

function mcpProblems(config) {
  const problems = unknownFields(config, ['mcpServers'], '.mcp.json')
  const servers = Object.entries(config.mcpServers ?? {})
  return [...problems, ...servers.flatMap(([name, server]) => serverProblems(name, server))]
}

const JSON_FILES = { '.claude/settings.json': settingsProblems, '.mcp.json': mcpProblems }

async function checkJson(root, file) {
  const { text, value, problem } = await readJson(root, file)
  return problem ? [problem] : JSON_FILES[file](value).map((one) => found(file, text, one))
}

export async function run({ root }) {
  const files = await listFiles(root)
  const manifest = files.includes('package.json') ? JSON.parse(await readText(root, 'package.json')) : {}
  const context = { root, files, scripts: Object.keys(manifest.scripts ?? {}) }

  const documents = files.filter(
    (file) => file === 'CLAUDE.md' || /^\.claude\/(rules|skills|agents)\/.+\.md$/.test(file),
  )
  const skillFolders = new Set(files.map((file) => /^\.claude\/skills\/[^/]+(?=\/)/.exec(file)?.[0]).filter(Boolean))
  const unreadable = [...skillFolders]
    .filter((folder) => !files.includes(`${folder}/SKILL.md`))
    .map((folder) => ({ file: `${folder}/SKILL.md`, message: 'Filen mangler, så færdigheden findes ikke for Claude.' }))
  const perFile = await Promise.all([
    ...documents.map((file) => checkDocument(file, context)),
    ...Object.keys(JSON_FILES)
      .filter((file) => files.includes(file))
      .map((file) => checkJson(root, file)),
  ])
  return [...unreadable, ...perFile.flat()]
}
