import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { findAccepted, findUnknown, readKnown } from '../../scripts/checks/sonar-accepted.mjs'
import { JOBS, judge } from '../../scripts/github/all-checks.mjs'
import { readFindings } from '../../scripts/github/codeql-findings.mjs'
import { byCode, listFiles } from '../../scripts/lib/files.mjs'
import { PARTS } from '../../scripts/lib/parts.mjs'
import { STEPS } from '../../scripts/lib/steps.mjs'
import { parse } from 'yaml'
import { repo, run } from './project'
import { allJobs, commandsOf, eventsOf, jobOf, jobsOf, read } from './workflow-files'

describe('checks.yml', () => {
  // Written out here, so that a check cannot go without this list being changed too.
  const names = ['rules', 'app', 'check-program', 'codeql', 'dependencies', 'sonarqube']
  const last = jobOf('checks', 'all-checks')

  it('has every job, and all-checks waits for each of them', () => {
    expect(Object.keys(jobsOf('checks'))).toEqual([...names, 'all-checks'])
    expect(last.needs).toEqual(names)
    expect(Object.keys(JOBS)).toEqual(names)
    expect(last.if).toBe('always()')
    expect(commandsOf(last)).toContain('node scripts/github/all-checks.mjs')
  })

  // A pull request to another branch is checked together with that branch, which may have emptied the check
  // program, but its marks are put on the same commit. They would then count for main too.
  it('looks only at pull requests to main, and gives no mark after a change of branch', () => {
    expect(eventsOf('checks').pull_request).toEqual({ branches: ['main'] })
  })

  // The first versions of the file looked at every pull request and called the job all-checks. A branch that
  // starts from one of them must not be able to give the mark that main asks for.
  it('has a name that no older version of the file can give', () => {
    expect(last.name).toBe('Klar til main')
    const others = allJobs().filter(({ name }) => name === last.name)
    expect(others).toHaveLength(1)
  })

  it('runs every step of the check program', () => {
    const { packages, ...jobs } = PARTS as Record<string, string[]>
    for (const name of Object.keys(jobs)) {
      const commands = commandsOf(jobOf('checks', name))
      expect(commands).toContain(`node scripts/check.mjs --all --part=${name}`)
      // A poisoned package must be found before it is on the machine.
      const isFirst = commands.indexOf('node scripts/check.mjs --part=packages')
      expect(isFirst).toBeGreaterThan(-1)
      expect(isFirst).toBeLessThan(commands.findIndex((command) => command?.startsWith('npm ci')))
    }
    const inJobs = [packages, ...Object.values(jobs)].flat() as string[]
    expect(inJobs.toSorted(byCode)).toEqual(STEPS.map(({ name }) => name).toSorted(byCode))
  })

  // Written out: these run code from the change, so nothing may move into the job "rules" from here unseen.
  it('keeps what runs the code of the app out of the job with the rules', () => {
    expect([...PARTS.app, ...PARTS['check-program']]).toEqual(['tests', 'build', 'build-output', 'browser', 'scripts'])
  })

  it('is judged by the program from main before a deploy', () => {
    const condition = "{{ inputs.commit && 'refs/heads/main' || '' }}"
    expect(last.steps?.[0]?.with?.ref).toBe(['$', condition].join(''))
  })
})

describe('the key to SonarQube', () => {
  const { env = {}, steps = [] } = jobOf('checks', 'sonarqube')
  const key = ['$', '{{ secrets.SONAR_TOKEN }}'].join('')

  // The key can do whatever the person behind it can. A change that nobody has approved must not see it.
  it('is only given to the scan and to a program from main', () => {
    const withKey = steps.filter((step) => step.env?.SONAR_TOKEN === key)
    expect(Object.values(env)).not.toContain(key)
    expect(withKey.map(({ uses, run }) => run ?? uses?.split('@')[0])).toEqual([
      'SonarSource/sonarqube-scan-action',
      'node approved/scripts/checks/sonar-accepted.mjs',
    ])
  })

  // The scan's settings can name another server to send the key to, and another program to start with it.
  it('is sent where the settings on main say, whatever the branch has written', () => {
    const approved = steps.findIndex((step) => step.with?.path === 'approved')
    const scan = steps.findIndex(({ uses }) => uses?.startsWith('SonarSource/'))
    expect(steps[approved]?.with).toMatchObject({ ref: 'refs/heads/main', 'persist-credentials': false })
    expect(approved).toBeLessThan(scan)
    const options = String(steps[scan]?.with?.args).split(/\s+/)
    expect(options).toContain('-Dproject.settings=approved/sonar-project.properties')
    expect(options).toContain('-Dsonar.host.url=https://sonarcloud.io')
  })

  it('is given to no other job', () => {
    const others = [...allJobs()].filter(({ name }) => name !== 'SonarQube').flatMap(({ steps: all = [] }) => all)
    expect(others.filter((step) => step.env?.SONAR_TOKEN)).toEqual([])
  })
})

describe('every workflow', () => {
  const steps = allJobs().flatMap(({ steps: all = [] }) => all)
  const commands = allJobs().flatMap(commandsOf)

  it('lets nothing go on after an error', () => {
    expect(JSON.stringify(allJobs())).not.toContain('continue-on-error')
  })

  it('keeps nothing from one run to the next', () => {
    const nodes = steps.filter(({ uses }) => uses?.startsWith('actions/setup-node@'))
    expect(nodes.length).toBeGreaterThan(0)
    for (const node of nodes) expect(node.with).toMatchObject({ 'package-manager-cache': false })
  })

  it('runs no install scripts from packages', () => {
    const installs = commands.filter((command) => command?.includes('npm '))
    expect(new Set(installs)).toEqual(new Set(['npm ci --ignore-scripts --no-audit --no-fund']))
  })

  it('has no text from outside inside a command', () => {
    expect(commands.filter((command) => command?.includes('{{'))).toEqual([])
  })
})

describe('all-checks', () => {
  const green = Object.fromEntries(Object.keys(JOBS).map((name) => [name, { result: 'success' }]))
  const isPublic = { isPrivate: false, event: 'pull_request', sonarKey: 'key' }
  const isGreen = (changes: object, situation: object = isPublic) =>
    judge({ ...green, ...changes }, situation).every(({ ok }: { ok: boolean }) => ok)
  const skipped = { result: 'skipped' }

  it('is green when everything is', () => {
    expect(isGreen({})).toBe(true)
  })

  it.each(['failure', 'cancelled', 'skipped', 'something new'])('is red when a job is: %s', (result) => {
    for (const name of Object.keys(JOBS)) expect(isGreen({ [name]: { result } })).toBe(false)
  })

  it('is red when a job is gone', () => {
    for (const name of Object.keys(JOBS)) expect(isGreen({ [name]: undefined })).toBe(false)
  })

  it('is red when a job it does not know fails or is skipped', () => {
    expect(isGreen({ extra: { result: 'failure' } })).toBe(false)
    expect(isGreen({ extra: skipped })).toBe(false)
  })

  it('knows what cannot run in a private repository', () => {
    const situation = { ...isPublic, isPrivate: true }
    expect(isGreen({ codeql: skipped, dependencies: skipped }, situation)).toBe(true)
    expect(isGreen({ sonarqube: skipped }, situation)).toBe(false)
    expect(isGreen({ app: skipped }, situation)).toBe(false)
  })

  it('knows when SonarQube is not set up', () => {
    expect(isGreen({ sonarqube: skipped }, { ...isPublic, sonarKey: '' })).toBe(true)
    expect(isGreen({ sonarqube: { result: 'failure' } }, { ...isPublic, sonarKey: '' })).toBe(false)
  })

  it('knows what a release leaves out', () => {
    const situation = { ...isPublic, event: 'release' }
    expect(isGreen({ sonarqube: skipped, dependencies: skipped }, situation)).toBe(true)
    expect(isGreen({ codeql: skipped }, situation)).toBe(false)
  })
})

describe('dependabot.yml', () => {
  const { updates } = parse(read('.github/dependabot.yml')) as {
    updates: { 'package-ecosystem': string; ignore: { 'dependency-name': string }[] }[]
  }

  // Its pull requests belong to nobody, so the owner could approve what her own Claude has added to one.
  it('never changes a protected file', () => {
    expect(updates.map((update) => update['package-ecosystem'])).toEqual(['npm'])
    const tools = Object.keys(JSON.parse(read('scripts/check-tools.json')) as object)
    expect(updates[0]?.ignore.map((entry) => entry['dependency-name'])).toEqual(tools)
  })
})

describe('protected files', () => {
  const patterns = JSON.parse(read('scripts/protected-files.json')) as string[]
  const owners = read('.github/CODEOWNERS')
    .split('\n')
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => line.split(/\s+/))

  it('are the same in CODEOWNERS, and all have an owner', () => {
    expect(owners.map(([pattern]) => pattern)).toEqual(patterns)
    for (const [, ...names] of owners) expect(names.join(' ')).toMatch(/^@[\w-]+( @[\w-]+)*$/)
    // GitHub uses the last line that fits, so everybody has to be on every line.
    expect(new Set(owners.map(([, ...names]) => names.join(' '))).size).toBe(1)
  })

  it('exist, though .mcp.json may come later', () => {
    expect(patterns.filter((path) => path !== '/.mcp.json' && !existsSync(join(repo, path)))).toEqual([])
  })

  it('include every settings file at the top, unless it is left open on purpose', async () => {
    const open = ['.prettierignore', 'index.html', 'package-lock.json', 'package.json']
    const files = ((await listFiles(repo)) as string[]).filter((file) => !file.includes('/') && !file.endsWith('.md'))
    expect(files.filter((file) => !open.includes(file) && !patterns.includes(`/${file}`))).toEqual([])
  })
})

describe('codeql-findings', () => {
  const find = (reports: object[]) => {
    const folder = mkdtempSync(join(tmpdir(), 'laesel-codeql-'))
    try {
      reports.forEach((report, index) => {
        writeFileSync(join(folder, `${index}.sarif`), JSON.stringify(report))
      })
      return readFindings(folder) as string[]
    } finally {
      rmSync(folder, { recursive: true })
    }
  }
  const physicalLocation = { artifactLocation: { uri: 'src/a.ts' }, region: { startLine: 3 } }
  const finding = { ruleId: 'js/xss', message: { text: 'Bad' }, locations: [{ physicalLocation }] }

  it('finds nothing in empty reports', () => {
    expect(find([{ runs: [{ results: [] }] }])).toEqual([])
  })

  it('finds a problem in any of the languages', () => {
    const reports = [{ runs: [{ results: [] }] }, { runs: [{ results: [finding] }] }]
    expect(find(reports)).toEqual(['src/a.ts:3: Bad (js/xss)'])
  })

  it('stops the job, except when an earlier release is put back', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'laesel-codeql-'))
    writeFileSync(join(folder, 'a.sarif'), JSON.stringify({ runs: [{ results: [finding] }] }))
    const runProgram = (ROLLBACK: string) =>
      run(repo, ['scripts/github/codeql-findings.mjs'], { CODEQL_RESULTS: folder, ROLLBACK, GITHUB_STEP_SUMMARY: '' })
    const [ordinary, rollback] = [await runProgram('false'), await runProgram('true')]
    rmSync(folder, { recursive: true })
    expect([ordinary.status, rollback.status]).toEqual([1, 0])
    expect(rollback.stdout).toContain('js/xss')
  })

  it('is red without an answer', () => {
    expect(() => find([])).toThrow('ikke afleveret')
    expect(() => find([{ runs: [{}] }])).toThrow('ikke færdig')
  })
})

describe('sonar-accepted', () => {
  // As SonarQube Cloud answers, without the fields that are not used.
  const issue = { rule: 'typescript:S109', component: 'laesel:src/a.ts', message: 'No magic number: 50.' }
  const hotspot = { ruleKey: 'typescript:S5852', component: 'laesel:src/b.ts', message: 'Slow pattern' }
  type Found = Record<'rule' | 'file' | 'message', string>
  const known = { rule: 'typescript:S109', file: 'src/a.ts', message: 'No magic number: 50.', reason: 'Fordi' }

  const answer = (list: string, all: object[], page: string | null) => ({
    paging: { total: all.length },
    [list]: all.slice((Number(page) - 1) * 500, Number(page) * 500),
  })
  const ask = (issues: object[], hotspots: object[], status = 200) => {
    const fetch = (address: string) => {
      const { pathname, searchParams } = new URL(address)
      const isIssues = pathname === '/api/issues/search'
      const body = answer(isIssues ? 'issues' : 'hotspots', isIssues ? issues : hotspots, searchParams.get('p'))
      return Promise.resolve(Response.json(body, { status: isIssues ? 200 : status }))
    }
    const where = { pullRequest: '7' }
    return findAccepted({ project: 'laesel', where, token: 'x', fetch: fetch as typeof globalThis.fetch }) as Promise<
      Found[]
    >
  }

  it('is green for a finding in the list', async () => {
    expect(findUnknown(await ask([issue], []), [known])).toEqual([])
  })

  it('is red for one that is not, also a hotspot and a second one just like it', async () => {
    const unknown = findUnknown(await ask([issue, issue], [hotspot]), [known]) as Found[]
    expect(unknown.map(({ file }) => file)).toEqual(['src/a.ts', 'src/b.ts'])
  })

  it('reads every page', async () => {
    expect(
      await ask(
        Array.from({ length: 501 }, () => issue),
        [],
      ),
    ).toHaveLength(501)
  })

  it('is red without an answer', async () => {
    await expect(ask([], [], 404)).rejects.toThrow('svarede ikke')
  })

  it('has a reason for everything in the real list', () => {
    expect(readKnown()).toBeInstanceOf(Array)
  })
})
