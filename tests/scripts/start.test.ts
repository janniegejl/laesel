// The setup that Lars and Jannie run themselves. GitHub, Google and the terminal are all pretended here, so this
// proves what is asked for, and not that GitHub and Google answer as their documentation says.
import { execFileSync, spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { changeThroughPullRequest, filesWithOwner, ownerInWorkflows } from '../../scripts/start/lib/changes.mjs'
import { publishing, sonar } from '../../scripts/start/lib/connections.mjs'
import * as firebase from '../../scripts/start/lib/firebase.mjs'
import { createGitHub } from '../../scripts/start/lib/gh.mjs'
import { giveClaudeKey, newKeyPage, saveKey, tryKey } from '../../scripts/start/lib/key.mjs'
import { afterTransfer, beforeOwners, lockedMain } from '../../scripts/start/lib/locks.mjs'
import { borrowLogin } from '../../scripts/start/lib/login.mjs'
import { runSteps, showSteps } from '../../scripts/start/lib/steps.mjs'
import { requireHuman } from '../../scripts/start/lib/terminal.mjs'
import { prepareFolder, steps as stepsOfJannie } from '../../scripts/start/setup-jannie.mjs'
import { jannieLine, steps as stepsOfLars } from '../../scripts/start/setup-lars.mjs'
import { repo, webKey } from './project'

let folder: string
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'laesel-start-'))
})
afterEach(() => rmSync(folder, { recursive: true, force: true }))

const read = (path: string) => readFileSync(join(repo, path), 'utf8')
const noWait = () => Promise.resolve()
const me = { id: 7, login: 'jannie' }

/** Answers the questions in order, and keeps everything that is said, copied and opened. */
function createTerminal(answers: string[] = []) {
  const said: string[] = []
  const copied: string[] = []
  const opened: string[] = []
  const add = (list: string[]) => (text: string) => {
    list.push(text)
  }
  const next = (question: string) => {
    said.push(question)
    const answer = answers.shift()
    return answer === undefined ? Promise.reject(new Error(`no answer for: ${question}`)) : Promise.resolve(answer)
  }
  return {
    ...{ said, copied, opened },
    say: add(said),
    ask: next,
    askSecret: next,
    askUntil: next,
    confirm: async (question: string) => (await next(question)) === 'ja',
    pause: async (text: string) => {
      await next(text)
    },
    open: add(opened),
    copy: add(copied),
    paste: () => '',
  }
}

type Json = Record<string, unknown>
type Handler = (body: Json | undefined) => unknown
type Api = (method: string, path: string, body?: Json) => unknown

/** Remembers what is written, as GitHub does. */
function createFake(state: Json = {}, handlers: Record<string, Handler> = {}) {
  const writes: { method: string; path: string; body?: Json }[] = []
  const secrets: { args: string[]; input: string }[] = []
  const github = {
    repository: 'jannie/laesel',
    owner: () => github.repository.split('/')[0] ?? '',
    page: (path = '') => `https://github.com/${github.repository}${path}`,
    fileOnMain: (path: string) => state[`file:${path}`] as string | undefined,
    gh: (args: string[], { input = '' } = {}) => {
      secrets.push({ args, input })
      state[`${args[4] ?? ''}/secrets/${args[2] ?? ''}`] = {}
      return { status: 0, stdout: '', stderr: '' }
    },
    api: (method: string, path: string, body?: Json): unknown => {
      if (method === 'GET') return state[path]
      writes.push({ method, path, ...(body && { body }) })
      const handler = handlers[`${method} ${path}`]
      if (handler) return handler(body)
      if (path.endsWith('/variables')) state[`${path}/${String(body?.name)}`] = body
      else state[path] = { ...(state[path] as Json | undefined), ...body }
      return true
    },
  }
  return { github, writes, secrets, state }
}

const ENVIRONMENT = /^environments\/(\w+)(\/deployment-branch-policies)?$/

/** GitHub answers about locks and environments in another form than the one they are written in. */
function createLockable(files: Record<string, string> = {}) {
  const policies: Record<string, Json[]> = {}
  const fake = createFake(Object.fromEntries(Object.entries(files).map(([path, text]) => [`file:${path}`, text])), {
    'PUT branches/main/protection': (body) => {
      fake.state['branches/main/protection'] = {
        required_status_checks: body?.required_status_checks,
        required_pull_request_reviews: body?.required_pull_request_reviews,
        enforce_admins: { enabled: true },
        allow_force_pushes: { enabled: false },
        allow_deletions: { enabled: false },
      }
    },
    'POST rulesets': (body) => {
      fake.state.rulesets = [{ id: 1, name: body?.name }]
      fake.state['rulesets/1'] = body
    },
    'PUT immutable-releases': () => {
      fake.state['immutable-releases'] = { enabled: true }
    },
  })
  const { api } = fake.github
  fake.github.api = (method, path, body) => {
    const [found, name = '', isPolicies] = ENVIRONMENT.exec(path) ?? []
    if (!found) return api(method, path, body)
    if (method === 'GET') return isPolicies ? { branch_policies: policies[name] ?? [] } : fake.state[path]
    fake.writes.push({ method, path, ...(body && { body }) })
    if (isPolicies) policies[name] = [...(policies[name] ?? []), body ?? {}]
    else {
      const reviewers = (body?.reviewers ?? []) as { id: number }[]
      const required = {
        type: 'required_reviewers',
        reviewers: reviewers.map(({ id }) => ({ reviewer: { id } })),
      }
      fake.state[path] = {
        can_admins_bypass: true,
        deployment_branch_policy: body?.deployment_branch_policy,
        protection_rules: [{ type: 'branch_policy' }, ...(reviewers.length > 0 ? [required] : [])],
      }
    }
    return true
  }
  fake.state['secret-scanning/alerts?state=open'] = []
  return fake
}

const owners = (...names: string[]) => `# text\n/.github/ ${names.join(' ')}\n/scripts/ ${names.join(' ')}\n`

describe('only a person', () => {
  it('may start them', () => {
    const asInput = (isTTY: boolean) => ({ isTTY }) as unknown as typeof process.stdin
    expect(() => requireHuman({ env: {}, input: asInput(true) })).not.toThrow()
    expect(() => requireHuman({ env: { CLAUDECODE: '1' }, input: asInput(true) })).toThrow('Claude må ikke')
    expect(() => requireHuman({ env: {}, input: asInput(false) })).toThrow('Claude må ikke')
  })

  it.each([
    [process.execPath, 'setup-lars.mjs'],
    [process.execPath, 'setup-jannie.mjs'],
    ['bash', 'setup-jannie.sh'],
  ])('gets further than the first line: %s %s', (program, file) => {
    const run = spawnSync(program, [join(repo, 'scripts', 'start', file)], { encoding: 'utf8', input: '' })
    expect(run.status).toBe(1)
    expect(run.stdout + run.stderr).toContain('Claude må ikke starte det')
  })

  it('finds them, for no npm script starts them', () => {
    expect(read('package.json')).not.toContain('scripts/start')
  })
})

describe('gh', () => {
  const answer = (status: number, stdout = '', stderr = '') => ({ status, stdout, stderr })

  it('is asked about this repository with this login, whatever the shell says', () => {
    const run = vi.fn(() => answer(0, '{"a":1}'))
    const env = { GH_TOKEN: 'x', GITHUB_TOKEN: 'x', GH_REPO: 'other/repo', HOME: '/h' }
    const github = createGitHub({ repository: 'a/laesel', env, run: run as never })
    expect(github.api('PUT', 'keys', { b: 2 })).toEqual({ a: 1 })
    const args = ['api', '--hostname', 'github.com', '-X', 'PUT', 'repos/a/laesel/keys', '--input', '-']
    const options = { encoding: 'utf8', input: '{"b":2}', env: { HOME: '/h', GH_PROMPT_DISABLED: '1' } }
    expect(run).toHaveBeenCalledExactlyOnceWith('gh', args, options)
  })

  it('tells missing from refused', () => {
    const github = (stderr: string) => {
      const run = () => answer(1, '', stderr)
      return createGitHub({ repository: 'a/laesel', env: {}, run: run as never }) as { api: Api }
    }
    expect(github('gh: Not Found (HTTP 404)').api('GET', 'x')).toBeUndefined()
    expect(github('gh: Conflict (HTTP 409)').api('GET', 'x')).toBeUndefined()
    expect(() => github('gh: Conflict (HTTP 409)').api('PUT', 'x')).toThrow('409')
    expect(() => github('gh: Upgrade (HTTP 403)').api('GET', 'x')).toThrow('403')
  })
})

describe('the locks', () => {
  const contextOf = (fake: ReturnType<typeof createFake>) => ({
    ...{ github: fake.github, me, confirmed: new Set<string>(), terminal: createTerminal() },
  })

  it('are all set, and a second run changes nothing', async () => {
    const fake = createLockable({ '.github/CODEOWNERS': owners('@lars', '@jannie') })
    const context = contextOf(fake)
    // Only a person can set this one, on the page.
    context.terminal.pause = () => {
      ;(fake.state['environments/production'] as Json).can_admins_bypass = false
      return Promise.resolve()
    }
    await runSteps([...afterTransfer, lockedMain], context, noWait)
    const bodyOf = (path: string) => fake.writes.findLast((write) => write.path === path)?.body
    expect(bodyOf('environments/production')).toEqual({
      reviewers: [{ type: 'User', id: 7 }],
      prevent_self_review: false,
      deployment_branch_policy: { protected_branches: false, custom_branch_policies: true },
    })
    const policies = fake.writes.filter(({ path }) => path === 'environments/production/deployment-branch-policies')
    expect(policies.map(({ body }) => body)).toEqual([
      { name: 'v*', type: 'tag' },
      { name: 'main', type: 'branch' },
    ])
    expect(bodyOf('branches/main/protection')).toEqual({
      required_status_checks: { strict: true, checks: [{ context: 'Klar til main', app_id: 15368 }] },
      enforce_admins: true,
      required_pull_request_reviews: {
        dismiss_stale_reviews: true,
        require_code_owner_reviews: true,
        require_last_push_approval: true,
        required_approving_review_count: 0,
      },
      ...{ restrictions: null, allow_force_pushes: false, allow_deletions: false },
    })

    fake.writes.length = 0
    await runSteps([...afterTransfer, lockedMain], context, noWait)
    expect(fake.writes).toEqual([])
  })

  it('ask for an owner’s approval only when there are two, or the only one is shut out', async () => {
    const fake = createLockable({ '.github/CODEOWNERS': owners('@lars') })
    const reviews = () => (fake.state['branches/main/protection'] as Json).required_pull_request_reviews
    const context = contextOf(fake)
    context.terminal.pause = () => Promise.resolve()
    await runSteps(beforeOwners, context, noWait)
    expect(reviews()).toMatchObject({ require_code_owner_reviews: false, require_last_push_approval: false })
    fake.state['file:.github/CODEOWNERS'] = owners('@lars', '@jannie')
    await runSteps([lockedMain], contextOf(fake), noWait)
    expect(reviews()).toMatchObject({ require_code_owner_reviews: true, require_last_push_approval: true })
  })

  it('are never made weaker by a new run, also when a protected file has one owner', async () => {
    const fake = createLockable({ '.github/CODEOWNERS': owners('@lars', '@jannie') })
    const context = contextOf(fake)
    context.terminal.pause = () => Promise.resolve()
    await runSteps([lockedMain], context, noWait)
    fake.state['file:.github/CODEOWNERS'] = `${owners('@lars', '@jannie')}/new.mjs @lars\n`
    fake.writes.length = 0
    await runSteps([...beforeOwners, lockedMain], context, noWait)
    expect(fake.writes.filter(({ path }) => path.startsWith('branches/'))).toEqual([])
    fake.state['branches/main/protection'] = undefined
    await expect(runSteps([lockedMain], context, noWait)).rejects.toThrow('CODEOWNERS')
  })

  it('see a rule for tags that lets somebody through', async () => {
    const fake = createLockable()
    const tags = afterTransfer.filter(({ title }) => title === 'Intet tag må hedde main')
    await runSteps(tags, contextOf(fake), noWait)
    fake.state['rulesets/1'] = { ...(fake.state['rulesets/1'] as Json), bypass_actors: [{ actor_id: 5 }] }
    fake.writes.length = 0
    await runSteps(tags, contextOf(fake), noWait)
    expect(fake.writes).toHaveLength(1)
  })

  it('wait for a person to look for keys, and stop when GitHub has found one', async () => {
    const step = afterTransfer.filter(({ title }) => title === 'GitHub har ikke fundet nøgler i historikken')
    const fake = createLockable()
    const context = contextOf(fake)
    await expect(runSteps(step, context, noWait)).rejects.toThrow('no answer')
    fake.state['secret-scanning/alerts?state=open'] = [{ number: 1 }]
    context.terminal.pause = () => Promise.resolve()
    await expect(runSteps(step, context, noWait)).rejects.toThrow('ikke på plads')
  })

  it('stop when an environment is open for more than it should be', async () => {
    const fake = createLockable()
    fake.github.api('POST', 'environments/qa/deployment-branch-policies', { name: '*', type: 'branch' })
    await expect(runSteps(afterTransfer.slice(0, 1), contextOf(fake), noWait)).rejects.toThrow('branch *')
  })

  it('are only read when they are shown, also when GitHub refuses to tell', async () => {
    const fake = createLockable()
    const { api } = fake.github
    const refuse = () => ({ status: 1, stdout: '', stderr: 'Upgrade (HTTP 403)' })
    const refusing = createGitHub({ repository: 'a/b', env: {}, run: refuse as never }) as typeof fake.github
    fake.github.api = (method, path, body) =>
      path === 'rulesets' ? refusing.api(method, path) : api(method, path, body)
    const context = contextOf(fake)
    await showSteps(afterTransfer, context)
    expect(fake.writes).toEqual([])
    expect(context.terminal.said).toContain('– Miljøet production: mangler')
    expect(context.terminal.said).toContain('– Intet tag må hedde main: kan ikke ses endnu')
  })

  it('are said to be missing when GitHub did not take them', async () => {
    const step = { title: 'Lås', isDone: () => false, run: () => undefined }
    await expect(runSteps([step], contextOf(createFake()), noWait)).rejects.toThrow('"Lås" er ikke på plads')
  })
})

/** The real file as it was before there were projects, so the test holds both before and after the setup. */
const configWithoutProjects = () =>
  read(firebase.CONFIG_FILE).replace(/^ {2}(qa|production): (?:\{[\s\S]*?^ {2}\}|'[^']*'),$/gm, '  $1: null,')

const NUMBER = '123456789012'
const project = (id: string) => ({
  config: {
    apiKey: webKey(),
    authDomain: `${id}.firebaseapp.com`,
    projectId: id,
    appId: `1:${NUMBER}:web:0a1b2c`,
    messagingSenderId: NUMBER,
  },
  address: `https://${id}.web.app`,
})
const answerFor = (id: string) => ({ ...project(id), type: 'project', number: NUMBER, location: 'eur3' })

describe('the Firebase projects', () => {
  it('are written into the real file and read again, one at a time', async () => {
    const empty = configWithoutProjects()
    const one = firebase.writeProject(empty, 'production', project('laesel-prod'))
    const both = firebase.writeProject(one, 'qa', project('laesel-qa'))
    expect(await firebase.readProjects(one)).toEqual({
      qa: { config: null, address: null },
      production: project('laesel-prod'),
    })
    expect(await firebase.readProjects(both)).toEqual({ qa: project('laesel-qa'), production: project('laesel-prod') })
    expect(() => firebase.writeProject(both, 'qa', project('other-qa'))).toThrow('allerede')
    const prettier = join(repo, 'node_modules', 'prettier', 'bin', 'prettier.cjs')
    const args = [prettier, '--config', join(repo, '.prettierrc.json'), '--stdin-filepath', 'x.ts']
    expect(execFileSync(process.execPath, args, { input: both, encoding: 'utf8' })).toBe(both)
  })

  it.each([
    ['another project', answerFor('laesel-prod'), 'laesel-prod'],
    ['the wrong place', { ...answerFor('laesel-qa'), location: 'nam5' }, 'nam5'],
    ['another number', { ...answerFor('laesel-qa'), number: '1' }, 'nummer'],
    ['an address with code', { ...answerFor('laesel-qa'), address: "https://x.web.app',a:'" }, 'Adressen'],
    ['code for a key', { ...answerFor('laesel-qa'), config: { ...project('laesel-qa').config, apiKey: "'+x" } }, 'api'],
  ])('are refused with %s', (_, answer, message) => {
    expect(() => firebase.checkProject(answer, 'laesel-qa')).toThrow(message)
  })

  it('are understood when the terminal broke the line', () => {
    const line = `x\nLAESEL ${JSON.stringify(answerFor('laesel-qa'))} SLUT\n`
    const broken = line.replace('firebaseapp', 'fire\r\nbaseapp')
    expect(firebase.readAnswer(broken, 'project')).toEqual(answerFor('laesel-qa'))
    expect(firebase.readAnswer(line, 'access')).toBeUndefined()
    expect(firebase.readAnswer('LAESEL {"type"', 'project')).toBeUndefined()
  })
})

/** Runs a block as Cloud Shell would, with pretended Google programs that write down how they were called. */
function runBlock(block: string, programs: Record<string, string>, keyboard = '') {
  for (const [name, code] of Object.entries(programs)) {
    writeFileSync(join(folder, name), `#!/usr/bin/env bash\necho "${name} $*" >> "$HOME/calls"\n${code}\n`)
    chmodSync(join(folder, name), 0o755)
  }
  writeFileSync(join(folder, 'keyboard'), keyboard)
  const path = `${folder}:${process.env.PATH ?? ''}`
  const env = { HOME: folder, PATH: path, LAESEL_TASTATUR: join(folder, 'keyboard') }
  const run = spawnSync('bash', [], { input: block, encoding: 'utf8', env, timeout: 20_000 })
  return { ...run, calls: readFileSync(join(folder, 'calls'), 'utf8') }
}

describe('the block that gives GitHub access', () => {
  const access = (environment: string) => firebase.accessFor({ environment, repository: 'jannie/laesel', id: 42 })

  it('lets in only our own deploy.yml on main, and production only through its environment', () => {
    const both =
      "assertion.repository_id == '42' && assertion.job_workflow_ref == 'jannie/laesel/.github/workflows/deploy.yml@refs/heads/main'"
    expect(access('qa').BETINGELSE).toBe(both)
    expect(access('production').BETINGELSE).toBe(`${both} && assertion.environment == 'production'`)
  })

  const pool = 'projects/99/locations/global/workloadIdentityPools/github'
  const { BETINGELSE: condition } = access('production')
  const member = {
    role: 'roles/iam.workloadIdentityUser',
    member: `principalSet://iam.googleapis.com/${pool}/attribute.repository_id/42`,
  }
  const role = 'projects/laesel-prod/roles/laeselDeploy'
  const good = {
    ...{ type: 'access', project: 'laesel-prod', number: '99', keys: 0, members: [member], roles: [role] },
    providers: [{ name: `${pool}/providers/laesel-deploy`, condition }],
  }
  const expected = { project: 'laesel-prod', number: '99', id: 42, condition }

  it('ends with an answer that is accepted', () => {
    const policy = JSON.stringify({ bindings: [{ role: member.role, members: [member.member] }] })
    const gcloud = `case "$*" in
      *"projects describe"*) echo 99 ;;
      *"providers list"*) echo '${JSON.stringify([{ name: good.providers[0]?.name, attributeCondition: condition }]).replaceAll("'", String.raw`'\''`)}' ;;
      *"service-accounts get-iam-policy"*) echo '${policy}' ;;
      *"projects get-iam-policy"*) echo '${JSON.stringify([{ bindings: { role } }])}' ;;
      *"keys list"*) echo '[]' ;;
      *describe*) exit 1 ;;
    esac`
    const values = { PROJEKT: 'laesel-prod', REPO_ID: 42, ...access('production') }
    const { status, stdout, stderr, calls } = runBlock(firebase.cloudShellBlock('google-access', values), { gcloud })
    expect(stderr).toBe('')
    expect(status).toBe(0)
    const answer = firebase.readAnswer(stdout, 'access') as Json
    expect(answer).toEqual(good)
    expect(() => firebase.checkAccess(answer, expected)).not.toThrow()
    // The quotes in the condition have come through the shell.
    expect(calls).toContain(`--attribute-condition=${condition}`)
    expect(calls).toContain('providers create-oidc laesel-deploy')
  })

  it('gives the rights that the guide describes', () => {
    const rights = /--permissions=(\S+)/.exec(read('docs/opsaetning.md'))?.[1] ?? 'missing'
    expect(read('scripts/start/google-access.sh')).toContain(`RETTIGHEDER=${rights}\n`)
  })

  it.each([
    ['another condition', { providers: [{ ...good.providers[0], condition: 'true' }] }],
    ['a second provider', { providers: [...good.providers, ...good.providers] }],
    ['one more member', { members: [member, { role: 'roles/x', member: 'allUsers' }] }],
    ['one more role', { roles: [role, 'roles/owner'] }],
    ['a key', { keys: 1 }],
  ])('is refused with %s', (_, change) => {
    expect(() => firebase.checkAccess({ ...good, ...change }, expected)).toThrow('Udgiv ikke')
  })
})

describe('the block that sets up a project', () => {
  const { config, address } = project('laesel-qa')
  const block = firebase.cloudShellBlock('google-project', { PROJEKT: 'laesel-qa' })
  const gcloud = (place: string) => `case "$*" in
    *"projects describe"*) echo ${NUMBER} ;;
    *"databases describe"*) if [ -e "$HOME/database" ]; then echo ${place}; else exit 1; fi ;;
    *"databases create"*) touch "$HOME/database" ;;
    *print-access-token*) echo secret-token ;;
  esac`
  const signIn = JSON.stringify({
    signIn: { email: { enabled: true, passwordRequired: true } },
    client: { permissions: { disabledUserSignup: true } },
    emailPrivacyConfig: { enableImprovedEmailPrivacy: true },
  })
  const curl = `case "$*" in
    *"-X POST"*webApps*) touch "$HOME/app"; echo '{}' ;;
    *webApps/*/config*) echo '${JSON.stringify({ ...config, projectNumber: NUMBER })}' ;;
    *webApps*) if [ -e "$HOME/app" ]; then echo '{"apps":[{"appId":"${config.appId}"}]}'; else echo '{}'; fi ;;
    *sites*) echo '{"sites":[{"defaultUrl":"${address}"}]}' ;;
    *defaultSupportedIdpConfigs*) echo '{"enabled":true}' ;;
    *"-X GET"*admin/v2*) echo '${signIn}' ;;
    *) echo '{}' ;;
  esac`

  it('ends with an answer that is accepted', () => {
    const programs = { gcloud: gcloud('eur3'), curl, sleep: '' }
    const { status, stdout, stderr, calls } = runBlock(block, programs, 'jannie@example.com\n')
    expect(stderr).toBe('')
    expect(status).toBe(0)
    const answer = firebase.readAnswer(stdout, 'project') as ReturnType<typeof answerFor>
    expect(firebase.checkProject(answer, 'laesel-qa')).toEqual({ config, address })
    expect(calls).toContain('--location=eur3')
    expect(calls).toContain('"disabledUserSignup":true,"disabledUserDeletion":false')
    expect(stdout).toContain('Kontoen er oprettet')
    expect(stdout).not.toContain('secret-token')
  })

  it('stops before anything else when the database is in the wrong place', () => {
    const { status, stderr, calls } = runBlock(block, { gcloud: gcloud('nam5'), curl })
    expect(status).toBe(1)
    expect(stderr).toContain('nam5')
    expect(calls).not.toContain('webApps')
  })
})

describe('the new owner', () => {
  const workflows = ['qa', 'production', 'rollback'].map((name) => `.github/workflows/${name}.yml`)
  const withAddress = [...workflows, '.github/zizmor.yml']
  const CODEOWNERS = '.github/CODEOWNERS'

  it('is put into the real files, and beside the old one in CODEOWNERS', async () => {
    const state = Object.fromEntries([...withAddress, CODEOWNERS].map((path) => [`file:${path}`, read(path)]))
    const { github } = createFake(state)
    // Whoever it is now, so the test holds both before and after the transfer.
    const old = await ownerInWorkflows(github)
    const files = (await filesWithOwner(github, old, 'jannie')) as Record<string, string>
    for (const path of withAddress) {
      expect(files[path]).toContain('jannie/laesel/.github/workflows/deploy.yml')
      expect(files[path]).not.toContain(`${old}/laesel`)
    }
    const lines = files[CODEOWNERS]?.split('\n').filter((line) => line.startsWith('/')) ?? []
    expect(lines.length).toBeGreaterThan(10)
    expect(lines.filter((line) => !(line.includes(` @${old} `) && line.endsWith(' @jannie')))).toEqual([])
  })

  const change = {
    ...{ branch: 'work/x', title: 'T', message: 'chore: x', body: 'B', waitFor: 'Vent' },
    makeFiles: () => Promise.resolve({ 'a.txt': 'new' }),
  }
  const page = 'https://github.com/jannie/laesel/pull/2'

  it('comes as one pull request, and never as a write to main', async () => {
    const state = { 'git/ref/heads/main': { object: { sha: 'aaa' } }, 'git/commits/aaa': { tree: { sha: 'ttt' } } }
    const { github, writes } = createFake(state, {
      'POST git/trees': () => ({ sha: 'new-tree' }),
      'POST git/commits': () => ({ sha: 'new-commit' }),
      'POST pulls': () => ({ html_url: page }),
    })
    const terminal = createTerminal([''])
    await changeThroughPullRequest({ github, terminal }, change)
    const paths = ['git/trees', 'git/commits', 'git/refs', 'pulls']
    expect(writes.map(({ method, path }) => [method, path])).toEqual(paths.map((path) => ['POST', path]))
    expect(writes[1]?.body).toEqual({ message: 'chore: x', tree: 'new-tree', parents: ['aaa'] })
    expect(writes[2]?.body).toEqual({ ref: 'refs/heads/work/x', sha: 'new-commit' })
    expect(terminal.opened).toEqual([page])
  })

  it('finds the pull request from last time', async () => {
    const { github, writes } = createFake({ 'pulls?state=open&head=jannie:work/x': [{ html_url: page }] })
    await changeThroughPullRequest({ github, terminal: createTerminal(['']) }, change)
    expect(writes).toEqual([])
  })
})

describe('Lars’ way', () => {
  const step = (title: string) => stepsOfLars.filter((one) => one.title === title)
  const start = (state: Json, answers: string[], history: Record<string, string> = {}) => {
    const none = { total_count: 0 }
    const empty = { hooks: [], keys: [], 'actions/secrets': none, 'dependabot/secrets': none }
    const fake = createFake({
      ...{ '': { visibility: 'private' }, 'pulls?state=open&per_page=100': [], ...empty },
      ...state,
    })
    fake.github.repository = 'lars/laesel'
    const context = {
      github: fake.github,
      git: vi.fn((...args: string[]) => history[args[2] ?? ''] ?? ''),
      me: { id: 1, login: 'lars' },
      confirmed: new Set<string>(),
      runChecks: vi.fn(() => true),
      terminal: createTerminal(answers),
    }
    return { fake, context }
  }

  it('makes the repository public only after the checks and the whole name', async () => {
    const { fake, context } = start({}, ['', 'lars/laesel'])
    await runSteps(step('Repoet er offentligt'), context, noWait)
    expect(context.runChecks).toHaveBeenCalledOnce()
    // What once was in a pull request can be fetched by everybody, also when its branch is gone.
    expect(context.git).toHaveBeenCalledWith('fetch', '--quiet', 'origin', '+refs/pull/*/head:refs/remotes/pull/*')
    expect(fake.writes).toEqual([{ method: 'PATCH', path: '', body: { visibility: 'public' } }])
  })

  it.each([
    ['another answer', {}, {}, 'Intet er ændret'],
    ['a secret', { 'actions/secrets': { total_count: 1 } }, {}, 'secrets'],
    ['a webhook', { hooks: [{}] }, {}, 'Webhooks'],
    ['a list that cannot be seen', { hooks: undefined }, {}, 'kunne ikke ses'],
    ['an open pull request', { 'pulls?state=open&per_page=100': [{ number: 3, title: 'X' }] }, {}, '3 er åben'],
    ['private notes', {}, { '--oneline': 'abc noter' }, 'i historikken'],
    ['a real address', {}, { '--format=%ae%n%ce': 'a@example.com' }, 'a@example.com'],
  ])('keeps it private with %s', async (_, state, history, message) => {
    const { fake, context } = start(state, ['', 'ja'], history)
    await expect(runSteps(step('Repoet er offentligt'), context, noWait)).rejects.toThrow(message)
    expect(fake.writes).toEqual([])
  })

  it('keeps it private with red checks', async () => {
    const { fake, context } = start({}, [])
    context.runChecks = vi.fn(() => false)
    await expect(runSteps(step('Repoet er offentligt'), context, noWait)).rejects.toThrow('ikke grønne')
    expect(fake.writes).toEqual([])
  })

  it('moves it, waits for Jannie’s yes, and goes on with the new address', async () => {
    const jannie = { type: 'User', login: 'jannie', html_url: 'x' }
    const state = { 'pulls?state=open': [], '/users/jannie': jannie, '': { full_name: 'lars/laesel' } }
    const { fake, context } = start(state, ['jannie', 'jannie'])
    let waits = 0
    context.terminal.pause = () => {
      waits += 1
      if (waits === 2) fake.state[''] = { full_name: 'jannie/laesel' }
      return Promise.resolve()
    }
    await runSteps(step('Repoet er flyttet til Jannie'), context, noWait)
    expect(fake.writes).toEqual([{ method: 'POST', path: 'transfer', body: { new_owner: 'jannie' } }])
    expect(context.github.repository).toBe('jannie/laesel')
  })

  it('gives Jannie a line with a file that exists', () => {
    const path = /main\/(\S+)/.exec(jannieLine('jannie/laesel'))?.[1] ?? 'missing'
    expect(existsSync(join(repo, path))).toBe(true)
  })

  const limited = { deployment_branch_policy: { custom_branch_policies: true } }
  const reviewed = { protection_rules: [{ type: 'required_reviewers' }] }
  it.each([
    ['nobody approves', { ...limited, protection_rules: [] }],
    ['every branch may use it', reviewed],
    ['the owner can go round it', { ...limited, ...reviewed, can_admins_bypass: true }],
  ])('waits with Google while %s in production', async (_, environment) => {
    const { context } = start({ 'environments/production': environment }, [])
    context.terminal.pause = () => Promise.reject(new Error('waited'))
    await expect(runSteps(step('GitHub må udgive til produktion'), context, noWait)).rejects.toThrow('waited')
  })
})

describe('who can change Læsel', () => {
  const [onlyUs] = stepsOfJannie
  it('is asked about when somebody else has access or is invited', async () => {
    const state = { 'collaborators?per_page=100': [me], 'invitations?per_page=100': [{ invitee: { login: 'x' } }] }
    const context = { github: createFake(state).github, me, confirmed: new Set(), terminal: createTerminal(['nej']) }
    await expect(runSteps([onlyUs], context, noWait)).rejects.toThrow('Fjern de andre')
    expect(context.terminal.said.join('\n')).toContain('i Læsel: x.')
  })

  it('is not guessed when GitHub does not tell', async () => {
    const context = { github: createFake().github, me, confirmed: new Set(), terminal: createTerminal() }
    await expect(runSteps([onlyUs], context, noWait)).rejects.toThrow('viser ikke')
  })
})

describe('Jannie’s connections', () => {
  const text = firebase.writeProject(configWithoutProjects(), 'qa', project('laesel-qa'))
  const connect = (answers: string[]) => {
    const fake = createFake({ [`file:${firebase.CONFIG_FILE}`]: text })
    const context = { github: fake.github, me, confirmed: new Set<string>(), terminal: createTerminal(answers) }
    return { fake, context }
  }

  it('get the four variables that deploy.yml asks for, in the environment', async () => {
    const { fake, context } = connect(['ja'])
    await runSteps([publishing('qa'), publishing('production')], context, noWait)
    expect(new Set(fake.writes.map(({ path }) => path))).toEqual(new Set(['environments/qa/variables']))
    const written = Object.fromEntries(fake.writes.map(({ body }) => [String(body?.name), body?.value]))
    expect(written).toEqual({
      FIREBASE_PROJECT_ID: 'laesel-qa',
      FIREBASE_HOSTING_SITE: 'laesel-qa',
      GOOGLE_WORKLOAD_IDENTITY_PROVIDER: `projects/${NUMBER}/locations/global/workloadIdentityPools/github/providers/laesel-deploy`,
      GOOGLE_SERVICE_ACCOUNT: expect.stringMatching(/^laesel-deploy@laesel-qa\.iam\./),
    })
    for (const name of Object.keys(written)) expect(read('.github/workflows/deploy.yml')).toContain(`vars.${name}`)
  })

  it('wait while Google is not ready', async () => {
    const { fake, context } = connect(['nej'])
    await runSteps([publishing('qa')], context, noWait)
    expect(fake.writes).toEqual([])
  })

  it('save SonarQube’s key in both places without showing it', async () => {
    const key = 'k'.repeat(40)
    const { fake, context } = connect(['ja', '', 'jannie_laesel', 'jannie', key])
    await runSteps([sonar], context, noWait)
    expect(fake.secrets.map(({ args }) => args[4])).toEqual(['actions', 'dependabot'])
    expect(fake.secrets.every(({ args, input }) => input === key && !args.includes(key))).toBe(true)
    expect(context.terminal.said.join('\n')).not.toContain(key)
    expect(context.terminal.copied).toEqual([''])
  })
})

describe('Jannie’s own login', () => {
  type Settings = Record<string, string | undefined>
  /** `answer`: what GitHub says to the login after it is closed. */
  const start = (answer = '401') => {
    const calls: { args: string[]; env: Settings }[] = []
    const events: Record<string, () => void> = {}
    const asked: { args: string[]; input: string }[] = []
    const run = (program: string, args: string[], { env, input = '' }: { env: Settings; input?: string }) => {
      if (program === 'curl') {
        asked.push({ args, input })
        return { status: 0, stdout: answer }
      }
      calls.push({ args, env })
      if (args[1] === 'login') {
        writeFileSync(join(env.GH_CONFIG_DIR ?? '', 'hosts.yml'), 'github.com:\n    oauth_token: gho_secret\n')
      }
      return { status: 0 }
    }
    const once = (name: string, act: () => void) => {
      events[name] = act
    }
    const terminal = createTerminal()
    const onExit = { once, exit: () => events.exit?.() }
    const env = { HOME: '/h', GH_TOKEN: 'x' }
    const login = borrowLogin({ terminal, env, run: run as never, onExit: onExit as never, place: folder })
    const own = login.env as Settings
    return { login, own, home: own.GH_CONFIG_DIR ?? '', calls, asked, events, terminal }
  }

  it('never reaches the login that Claude uses, and is given back once', () => {
    const { login, own, home, calls, asked, terminal } = start()
    expect(calls[0]?.args).toContain('--insecure-storage')
    expect(own.GH_TOKEN).toBeUndefined()
    expect(existsSync(home)).toBe(true)
    expect(own.GIT_CONFIG_GLOBAL).toContain(home)
    expect([login.giveBack(), login.giveBack()]).toEqual([true, true])
    expect(terminal.said.at(-1)).toContain('også hos GitHub')
    // GitHub is asked, and the login is not where other programs can read it.
    expect(asked).toHaveLength(1)
    expect(asked[0]?.input).toContain('gho_secret')
    expect(asked[0]?.args.join(' ')).not.toContain('gho_secret')
    expect(calls.map(({ args }) => args[1])).toEqual(['login', 'logout'])
    expect(calls[1]?.env.GH_CONFIG_DIR).toBe(home)
    expect(existsSync(home)).toBe(false)
  })

  it('is removed when the script is stopped in the middle, and she is told if GitHub was not', () => {
    const { home, events, terminal, login } = start('200')
    events.SIGINT?.()
    expect(existsSync(home)).toBe(false)
    expect(terminal.said.at(-1)).toContain('Revoke')
    expect(login.giveBack()).toBe(false)
  })

  it('is cleared away if the Mac stopped in the middle last time', () => {
    const { home: old } = start()
    const { terminal } = start()
    expect(existsSync(old)).toBe(false)
    expect(terminal.said[0]).toContain('Revoke')
  })
})

describe('Claude’s key', () => {
  const key = `github_pat_${'a'.repeat(60)}`
  const WRITES = ['git/refs', 'pulls', 'issues']

  /** What GitHub answers a key that reaches these. */
  const fakeFetch = (reached: string[]) =>
    vi.fn((address: string, options: { method: string; body?: string }) => {
      const path = address.replace(/^https:\/\/api\.github\.com\/repos\/jannie\/laesel\/?/, '')
      const accepted = options.method === 'POST' ? 422 : 200
      const status = path === '' || reached.includes(path) ? accepted : 403
      const headers = { 'github-authentication-token-expiration': '2027-03-30 10:00:00 UTC' }
      return Promise.resolve(new Response('{}', { status, headers }))
    })
  const tryWith = (fetch: ReturnType<typeof fakeFetch>) => tryKey(key, 'jannie/laesel', fetch as never)

  it('is asked for with only what Claude needs', () => {
    const { name, description, ...wanted } = Object.fromEntries(new URL(newKeyPage('jannie')).searchParams)
    expect(name?.length).toBeLessThanOrEqual(40)
    expect(description).toBeTruthy()
    const rights = { contents: 'write', pull_requests: 'write', issues: 'write', actions: 'read' }
    expect(wanted).toEqual({ target_name: 'jannie', expires_in: '90', ...rights })
  })

  it('is tried before it is saved, only with requests that make nothing', async () => {
    const fetch = fakeFetch(WRITES)
    expect(await tryWith(fetch)).toBe('2027-03-30')
    for (const [, { method, body }] of fetch.mock.calls) expect(body).toBe(method === 'POST' ? '{}' : undefined)
  })

  it.each([
    'keys',
    'actions/secrets',
    'actions/variables',
    'deployments',
    'actions/workflows/qa.yml/dispatches',
    'environments/production/variables',
  ])('is refused if it reaches %s', async (path) => {
    await expect(tryWith(fakeFetch([...WRITES, path]))).rejects.toThrow('må ikke')
  })

  it.each(WRITES)('is refused if it cannot write %s', async (path) => {
    await expect(tryWith(fakeFetch(WRITES.filter((one) => one !== path)))).rejects.toThrow('kan ikke skrive')
  })

  it('replaces the old login, and is only given as text', () => {
    const run = vi.fn<(program: string, args: string[], options: { input?: string }) => object>(() => ({
      ...{ status: 0, stdout: 'Logged in to github.com account jannie', stderr: '' },
    }))
    saveKey(key, { env: {}, run: run as never })
    expect(run.mock.calls.map(([, args]) => args[1])).toEqual(['status', 'logout', 'login', 'status', 'setup-git'])
    expect(run.mock.calls[2]?.[2].input).toBe(key)
    expect(run.mock.calls.flatMap(([, args]) => args)).not.toContain(key)
  })

  it('is not called saved while an older login is still there', () => {
    const both = 'Logged in to github.com account a\nFailed to log in to github.com account b'
    const run = (_: string, args: string[]) => ({ status: args[1] === 'status' ? 1 : 0, stdout: both, stderr: '' })
    expect(() => saveKey(key, { env: {}, run: run as never })).toThrow('ældre adgang')
  })

  it('is not saved if it can do too much, and is never said', async () => {
    const save = vi.fn()
    const terminal = createTerminal([key, key, 'nej', key, 'ja'])
    const give = (test: () => Promise<string>) =>
      giveClaudeKey({ github: createFake().github, terminal, saveKey: save, tryKey: test })
    await expect(give(() => Promise.reject(new Error('too much')))).rejects.toThrow('too much')
    expect(save).not.toHaveBeenCalled()
    // Refused, but still a key: it must not stay on the clipboard.
    expect(terminal.copied).toEqual([''])
    await expect(give(() => Promise.resolve('2027-03-30'))).rejects.toThrow('Slet nøglen')
    expect(save).not.toHaveBeenCalled()
    await give(() => Promise.resolve('2027-03-30'))
    expect(save).toHaveBeenCalledExactlyOnceWith(key)
    expect(terminal.said.join('\n')).not.toContain(key)
  })
})

/** Runs a program at a real terminal. Python's own pty.spawn never ends on a Mac when the input is used up. */
const AT_TERMINAL = `
import os, pty, sys
child, terminal = pty.fork()
if child == 0:
    os.execv(sys.argv[1], sys.argv[1:])
os.write(terminal, sys.stdin.buffer.read())
while True:
    try:
        text = os.read(terminal, 4096)
    except OSError:
        break
    if not text:
        break
    os.write(1, text)
sys.exit(os.waitpid(child, 0)[1] >> 8)
`

describe('the first part on Jannie’s Mac', () => {
  /** Runs the file at a real terminal, on a Mac without Node and gh, where nothing real can be reached. */
  function runStart(programs: Record<string, string>, answers: string) {
    const all = {
      uname: 'echo Darwin',
      'xcode-select': 'echo /tools',
      curl: 'while [ $# -gt 0 ]; do [ "$1" = -o ] && echo package > "$2"; shift; done',
      sudo: 'for name in node gh; do printf "#!/bin/bash\\necho \\"$name \\$*\\" >> \\"$HOME/calls\\"\\n" > "$HOME/$name"; chmod +x "$HOME/$name"; done',
      git: '',
      ...programs,
    }
    for (const [name, code] of Object.entries(all)) {
      writeFileSync(join(folder, name), `#!/bin/bash\necho "${name} $*" >> "$HOME/calls"\n${code}\n`)
      chmodSync(join(folder, name), 0o755)
    }
    // Nothing else from this machine, which may have gh in the same folder as rm.
    for (const name of ['rm', 'mktemp', 'chmod']) {
      const place = ['/bin', '/usr/bin'].map((bin) => join(bin, name)).find((path) => existsSync(path)) ?? ''
      symlinkSync(place, join(folder, name))
    }
    const file = join(repo, 'scripts', 'start', 'setup-jannie.sh')
    const env = { HOME: folder, PATH: folder, LAESEL_PROGRAMS: folder, LAESEL_OWNER: 'jannie' }
    const args = ['-c', AT_TERMINAL, '/bin/bash', file, '--key']
    const run = spawnSync('/usr/bin/python3', args, { input: answers, encoding: 'utf8', env, timeout: 8000 })
    return { ...run, calls: readFileSync(join(folder, 'calls'), 'utf8') }
  }

  it('installs what is missing after a yes, and hands over the newest script', () => {
    const { status, calls } = runStart({ shasum: '' }, 'ja\n')
    expect(status).toBe(0)
    expect(calls.match(/^sudo installer/gm)).toHaveLength(2)
    expect(calls).toContain('git clone --quiet --depth 1 --branch main https://github.com/jannie/laesel.git')
    expect(calls).toMatch(/^node \S+\/laesel\/scripts\/start\/setup-jannie\.mjs --key$/m)
  })

  it('installs nothing that is not the expected file', () => {
    const { status, stdout, calls } = runStart({}, 'ja\n')
    expect(status).toBe(1)
    expect(stdout).toContain('ikke den ventede fil')
    expect(calls).not.toContain('sudo')
  })

  it('fetches nothing after a no', () => {
    const { status, calls } = runStart({}, 'nej\n')
    expect(status).toBe(1)
    expect(calls).not.toContain('curl')
  })
})

describe('the folder on Jannie’s Mac', () => {
  const prepare = (path: string) => {
    const run = vi.fn<(program: string, args: string[], folder: string) => void>()
    const terminal = createTerminal()
    prepareFolder({ github: createFake().github, terminal, me }, { folder: path, run })
    return { terminal, commands: run.mock.calls.map(([program, args]) => `${program} ${args.join(' ')}`) }
  }

  it('is fetched, and her commits carry the anonymous address', () => {
    const { commands } = prepare(join(folder, 'laesel'))
    expect(commands[0]).toContain('git clone https://github.com/jannie/laesel.git')
    expect(commands).toContain('git config --local user.email 7+jannie@users.noreply.github.com')
    expect(commands.slice(-2)).toEqual(['npm ci', 'npm run setup'])
  })

  it('is left alone when it is something else', () => {
    const { commands, terminal } = prepare(folder)
    expect(commands).toEqual([])
    expect(terminal.said[0]).toContain('ikke rørt')
  })
})
