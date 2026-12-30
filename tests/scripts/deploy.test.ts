import { createServer, type OutgoingHttpHeaders } from 'node:http'
import type { AddressInfo } from 'node:net'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { nextVersion } from '../../scripts/deploy/next-version.mjs'
import { describeRelease, findPulls, updateDraft } from '../../scripts/deploy/update-draft.mjs'
import { verifyLive } from '../../scripts/deploy/verify-live.mjs'
import { readAddress } from '../../scripts/deploy/verify-settings.mjs'
import { isEnvironmentReady, verifyVersion } from '../../scripts/deploy/verify-version.mjs'
import { createApi } from '../../scripts/lib/github.mjs'
import { createProject, git, removeProjects, repo } from './project'
import { jobOf } from './workflow-files'

afterAll(removeProjects)

type Answers = Record<string, unknown>

/** GitHub with these answers by "METHOD /path". Everything else is a 404. It remembers what was changed. */
function createGitHub(answers: Answers = {}) {
  const changes: { request: string; body: Record<string, unknown> }[] = []
  const fetch = (address: string, { method, body }: { method: string; body?: string }) => {
    const path = address.replace('https://api.github.com/repos/owner/laesel', '').replace(/\?.*/, '')
    const request = `${method} ${path}`
    if (body) changes.push({ request, body: JSON.parse(body) as Record<string, unknown> })
    const found = request in answers
    return Promise.resolve(Response.json(found ? answers[request] : {}, { status: found ? 200 : 404 }))
  }
  const api = createApi({ repository: 'owner/laesel', token: 'x', fetch: fetch as typeof globalThis.fetch })
  return { api, changes }
}

describe('next-version', () => {
  it.each([
    ['the first', [], 2026, 'v2026.1'],
    ['the next', ['v2026.1', 'v2026.3', 'v2026.2'], 2026, 'v2026.4'],
    ['after number nine', ['v2026.9', 'v2026.10'], 2026, 'v2026.11'],
    ['in a new year', ['v2026.3'], 2027, 'v2027.1'],
    ['among other tags', ['v2026.1', 'v2026.7-test', 'old'], 2026, 'v2026.2'],
  ])('names %s', (_, tags, year, expected) => {
    expect(nextVersion(tags, year)).toBe(expected)
  })
})

describe('verify-version', () => {
  let root: string
  let onMain: string
  let onBranch: string
  let onTheWay: string

  const commit = (message: string) => {
    git(root, 'commit', '-q', '--allow-empty', '-m', message)
    return git(root, 'rev-parse', 'HEAD').trim()
  }

  beforeAll(() => {
    root = createProject()
    // Two steps in a pull request, which is then merged. Only the merge has been through the checks and QA.
    commit('first')
    git(root, 'switch', '-q', '-c', 'work/done')
    onTheWay = commit('half done')
    git(root, 'tag', 'v2026.3')
    git(root, 'switch', '-q', '-')
    git(root, 'merge', '-q', '--no-ff', '-m', 'released', 'work/done')
    onMain = git(root, 'rev-parse', 'HEAD').trim()
    git(root, 'tag', 'v2026.1')
    const newest = commit('not released')
    git(root, 'update-ref', 'refs/remotes/origin/main', newest)
    git(root, 'switch', '-q', '-c', 'work/x')
    onBranch = commit('not on main')
    git(root, 'tag', 'v2026.2')
  })

  const published = Object.fromEntries(
    ['v2026.1', 'v2026.2', 'v2026.3'].map((tag) => [`GET /releases/tags/${tag}`, {}]),
  )
  /** GitHub where QA has run for the commit, with something changed. */
  const inQa = (run: object = {}, job: object = {}): Answers => ({
    ...published,
    'GET /actions/workflows/qa.yml/runs': {
      workflow_runs: [{ id: 5, head_sha: onMain, head_branch: 'main', event: 'push', ...run }],
    },
    'GET /actions/runs/5/jobs': {
      jobs: [
        { name: 'QA / Udgiv', conclusion: 'success' },
        { name: 'Release-kladden', conclusion: 'success', ...job },
      ],
    },
  })
  const verify = (changes: object, answers: Answers = inQa()) =>
    verifyVersion({
      ...{ api: createGitHub(answers).api, root, environment: 'production', commit: onMain, version: 'v2026.1' },
      ...changes,
    })

  it('accepts a published release on main', async () => {
    await expect(verify({})).resolves.toBeUndefined()
  })

  it('accepts a commit on main in QA before it is released', async () => {
    const commitOfMain = git(root, 'rev-parse', 'refs/remotes/origin/main').trim()
    await expect(verify({ environment: 'qa', commit: commitOfMain, version: 'v2026.9' })).resolves.toBeUndefined()
  })

  it.each(['qa', 'production'])('refuses a commit that is not on main, in %s', async (environment) => {
    await expect(verify({ environment, commit: onBranch, version: 'v2026.2' })).rejects.toThrow('ikke på main')
  })

  it.each(['qa', 'production'])('refuses a step on the way in a merged pull request, in %s', async (environment) => {
    const answers = inQa({ head_sha: onTheWay })
    await expect(verify({ environment, commit: onTheWay, version: 'v2026.3' }, answers)).rejects.toThrow('undervejs')
  })

  it.each<[string, object, object]>([
    ['another commit', { head_sha: 'b'.repeat(40) }, {}],
    ['a run that somebody started', { event: 'workflow_dispatch' }, {}],
    ['a run on a branch', { head_branch: 'work/x' }, {}],
    ['a red run', {}, { conclusion: 'failure' }],
    ['a run that published nothing', {}, { conclusion: 'skipped' }],
    ['a run that is not finished', {}, { conclusion: null }],
  ])('refuses production when QA only has %s', async (_, run, job) => {
    await expect(verify({}, inQa(run, job))).rejects.toThrow('ikke været i QA')
  })

  describe('a rollback in production', () => {
    const day = 86_400_000
    const now = Date.now()
    /** The release came so many days after the commit, which is from now. */
    const releasedAfter = (days: number): Answers => ({
      'GET /releases/tags/v2026.1': { published_at: new Date(now + days * day).toISOString() },
    })
    /** GitHub where the release has reached the users, with something changed. */
    const wasOut = (run: object = {}, step: object = {}): Answers => ({
      'GET /actions/workflows/production.yml/runs': {
        workflow_runs: [{ id: 6, head_sha: onMain, head_branch: 'v2026.1', event: 'release', ...run }],
      },
      'GET /actions/runs/6/jobs': {
        jobs: [
          {
            name: 'Produktion / Udgiv',
            conclusion: 'success',
            steps: [{ name: 'Se efter på adressen', conclusion: 'success', ...step }],
          },
        ],
      },
    })
    const rollBack = (daysLater: number, ...answers: Answers[]) =>
      verify({ isRollback: true, now: now + daysLater * day }, Object.assign({}, ...answers) as Answers)

    it('accepts a version that has been in QA and with the users', async () => {
      await expect(rollBack(10, inQa(), wasOut(), releasedAfter(1))).resolves.toBeUndefined()
    })

    it.each<[string, object, object]>([
      ['was rejected or failed', {}, { conclusion: 'failure' }],
      ['published nothing, since Firebase was not set up', {}, { conclusion: 'skipped' }],
      ['was of another version', { head_branch: 'v2026.2' }, {}],
      ['was of another commit', { head_sha: 'b'.repeat(40) }, {}],
    ])('refuses a version whose run %s', async (_, run, step) => {
      await expect(rollBack(10, inQa(), wasOut(run, step), releasedAfter(1))).rejects.toThrow('ikke været ude')
    })

    // GitHub deletes its runs after 90 days, and an older release may be the last one that worked.
    it('accepts missing runs only when they are so old that GitHub has deleted them', async () => {
      await expect(rollBack(100, releasedAfter(1))).resolves.toBeUndefined()
      await expect(rollBack(10, wasOut(), releasedAfter(1))).rejects.toThrow('ikke været i QA')
      await expect(rollBack(10, inQa(), releasedAfter(1))).rejects.toThrow('ikke været ude')
      await expect(rollBack(100, inQa({}, { conclusion: 'failure' }), releasedAfter(1))).rejects.toThrow('i QA')
      await expect(rollBack(100, wasOut({}, { conclusion: 'failure' }), releasedAfter(1))).rejects.toThrow('ude')
    })

    it('counts the age of the run in production from the release, not from the commit', async () => {
      await expect(rollBack(100, releasedAfter(80))).rejects.toThrow('ikke været ude')
      await expect(rollBack(100, wasOut(), releasedAfter(80))).resolves.toBeUndefined()
    })

    // It was released when nobody could see any longer whether it had been in QA.
    it('refuses a release that came long after its commit', async () => {
      await expect(rollBack(200, releasedAfter(90))).rejects.toThrow('ikke været i QA')
      await expect(rollBack(200, published)).rejects.toThrow('ikke været i QA')
    })
  })

  it('makes no exception for age when the version is not put back', async () => {
    const old = { now: Date.now() + 100 * 86_400_000 }
    await expect(verify(old, published)).rejects.toThrow('ikke været i QA')
  })

  it('knows the names of the job and the step that see the version with the users', () => {
    expect([jobOf('production', 'deploy').name, jobOf('deploy', 'deploy').name]).toEqual(['Produktion', 'Udgiv'])
    const last = jobOf('deploy', 'deploy').steps?.at(-1)
    expect(last).toMatchObject({ name: 'Se efter på adressen', run: 'node scripts/deploy/verify-live.mjs' })
  })

  it('refuses production when QA has never run', async () => {
    await expect(verify({}, published)).rejects.toThrow('ikke været i QA')
  })

  it('knows the name of the job that only runs when the version is in QA', () => {
    expect(jobOf('qa', 'draft').name).toBe('Release-kladden')
  })

  it('refuses a commit nobody knows', async () => {
    await expect(verify({ commit: '0'.repeat(40) })).rejects.toThrow('ikke på main')
  })

  it('refuses a version whose release is another commit', async () => {
    const other = git(root, 'rev-parse', 'refs/remotes/origin/main').trim()
    await expect(verify({ commit: other })).rejects.toThrow('andet commit')
  })

  it.each([
    ['is missing', {}],
    ['is a trial', { 'GET /releases/tags/v2026.1': { prerelease: true } }],
  ])('refuses production when the release %s', async (_, answers) => {
    await expect(verify({}, answers)).rejects.toThrow('ikke en udgivet release')
  })

  it.each([
    [{ environment: 'production; curl' }, 'Miljøet'],
    [{ commit: 'main' }, 'fulde nummer'],
    [{ commit: '--help' }, 'fulde nummer'],
    [{ version: 'v2026.1 --force' }, 'versionsnavn'],
    [{ version: '../v2026.1' }, 'versionsnavn'],
  ])('refuses %j', async (input, message) => {
    await expect(verify(input)).rejects.toThrow(message)
  })
})

describe('the environment on GitHub', () => {
  const ask = (environment: string, answers: Answers) =>
    isEnvironmentReady({ api: createGitHub(answers).api, environment })
  const reviewers = (count: number) => ({
    protection_rules: [
      { type: 'branch_policy' },
      { type: 'required_reviewers', reviewers: Array.from({ length: count }, () => ({ type: 'User' })) },
    ],
  })

  it('is not ready before somebody has made it', async () => {
    expect(await ask('production', {})).toBe(false)
  })

  it('is ready when production waits for a person', async () => {
    expect(await ask('production', { 'GET /environments/production': reviewers(1) })).toBe(true)
  })

  it.each([
    ['nothing', {}],
    ['a list without people', reviewers(0)],
  ])('stops when production is protected by %s', async (_, answer) => {
    await expect(ask('production', { 'GET /environments/production': answer })).rejects.toThrow('godkendelse')
  })

  it('needs no approval in QA', async () => {
    expect(await ask('qa', { 'GET /environments/qa': { protection_rules: [] } })).toBe(true)
  })
})

describe('verify-settings', () => {
  const settings = {
    FIREBASE_PROJECT_ID: 'laesel-qa',
    FIREBASE_HOSTING_SITE: 'laesel-qa',
    GOOGLE_WORKLOAD_IDENTITY_PROVIDER:
      'projects/1/locations/global/workloadIdentityPools/github/providers/laesel-deploy',
    GOOGLE_SERVICE_ACCOUNT: ['laesel-deploy', 'laesel-qa.iam.gserviceaccount.com'].join('@'),
  }

  it('gives the address', () => {
    expect(readAddress(settings, 'https://laesel-qa.web.app')).toBe('https://laesel-qa.web.app')
  })

  it('gives none before there is a project', () => {
    expect(readAddress({ ...settings, FIREBASE_PROJECT_ID: '' }, null)).toBeUndefined()
  })

  // Claude reads the address in the project and would otherwise look at another app, or at none.
  it.each([null, 'https://laesel.web.app', 'https://laesel-qa.web.app/'])(
    'stops when the project has %s as the address',
    (written) => {
      expect(() => readAddress(settings, written)).toThrow('https://laesel-qa.web.app')
    },
  )

  it('names what is missing or wrong', () => {
    const wrong = { ...settings, FIREBASE_HOSTING_SITE: 'https://x.web.app', GOOGLE_SERVICE_ACCOUNT: undefined }
    expect(() => readAddress(wrong, null)).toThrow('FIREBASE_HOSTING_SITE og GOOGLE_SERVICE_ACCOUNT')
  })
})

describe('update-draft', () => {
  const commit = 'a'.repeat(40)
  const draft = { id: 7, draft: true, name: 'v2026.2' }
  const update = (answers: Answers) => {
    const { api, changes } = createGitHub(answers)
    return { result: updateDraft({ api, version: 'v2026.3', commit, body: 'Nyt' }), changes }
  }

  it('makes the first draft', async () => {
    const { result, changes } = update({ 'GET /releases': [{ id: 1 }], 'POST /releases': { html_url: 'x' } })
    await expect(result).resolves.toBe('x')
    const body = { tag_name: 'v2026.3', target_commitish: commit, draft: true }
    expect(changes).toMatchObject([{ request: 'POST /releases', body }])
  })

  it('changes the draft that is there and never makes another', async () => {
    const { result, changes } = update({ 'GET /releases': [draft, { id: 1 }], 'PATCH /releases/7': { html_url: 'x' } })
    await result
    const body = { target_commitish: commit, draft: true }
    expect(changes).toMatchObject([{ request: 'PATCH /releases/7', body }])
  })

  it.each([
    ['there are two drafts', { 'GET /releases': [draft, { ...draft, id: 8 }] }, 'flere release-kladder'],
    ['the tag is there already', { 'GET /releases': [], 'GET /git/ref/tags/v2026.3': {} }, 'allerede et tag'],
    ['GitHub gives no list', {}, 'kender ikke'],
  ])('changes nothing when %s', async (_, answers, message) => {
    const { result, changes } = update(answers)
    await expect(result).rejects.toThrow(message)
    expect(changes).toEqual([])
  })

  it('writes the titles, and only as text', () => {
    const pulls = [
      { number: 1, title: 'Reolen kan sorteres\n# af @alle <b>' },
      { number: 2, title: 'Bump vue', user: { login: 'dependabot[bot]' } },
    ]
    const text = describeRelease({ pulls, isFirst: false, commit })
    expect(text).toContain('- Reolen kan sorteres \\# af @\u200Balle \\<b\\> (#1)\n')
    expect(text).toContain('- Opdaterede pakker (#2)')
    expect(text).not.toContain('Bump')
  })

  it('finds what came to main after the newest release', async () => {
    const root = createProject()
    const save = (message: string) => {
      git(root, 'commit', '-q', '--allow-empty', '-m', message)
      return git(root, 'rev-parse', 'HEAD').trim()
    }
    const pull = (number: number, changes = {}) => ({ number, merged_at: 'x', base: { ref: 'main' }, ...changes })
    const old = save('old')
    git(root, 'tag', 'v2026.10')
    git(root, 'tag', 'v2026.9')
    const [first, second] = [save('first'), save('second')]
    const { api } = createGitHub({
      [`GET /commits/${old}/pulls`]: [pull(1)],
      [`GET /commits/${first}/pulls`]: [pull(2), pull(9, { merged_at: null })],
      [`GET /commits/${second}/pulls`]: [pull(2), pull(3)],
    })
    const { isFirst, pulls } = await findPulls({ api, root, commit: second })
    expect(isFirst).toBe(false)
    expect(pulls.map(({ number }: { number: number }) => number)).toEqual([2, 3])
  })
})

describe('GitHub that does not answer', () => {
  it('is never taken for an empty answer', async () => {
    const fetch = () => Promise.resolve(new Response('', { status: 502 }))
    const api = createApi({ repository: 'owner/laesel', token: 'x', fetch })
    await expect(api('GET', '/releases')).rejects.toThrow('502')
  })
})

describe('verify-live', () => {
  const expected = { version: 'v2026.1', commit: 'a'.repeat(40), environment: 'production' }
  const config = JSON.parse(readFileSync(join(repo, 'firebase.json'), 'utf8')) as {
    hosting: { target: string; headers: { source: string; headers: { key: string; value: string }[] }[] }[]
  }
  const siteOf = (name: string) => {
    const found = config.hosting.find(({ target }) => target === name)
    if (!found) throw new Error(`no hosting for ${name}`)
    return found
  }
  const headersOf = (name: string, source: string) =>
    siteOf(name)
      .headers.filter((rule) => rule.source === source)
      .flatMap(({ headers }) => headers.map(({ key, value }) => [key, value]))

  const servers: ReturnType<typeof createServer>[] = []
  afterEach(() => {
    for (const server of servers.splice(0)) server.close()
  })

  interface Site {
    live?: object
    status?: number
    pageHeaders?: OutgoingHttpHeaders
    assetHeaders?: OutgoingHttpHeaders
    page?: string
  }

  /** The app as Firebase sends it, with something changed. */
  async function publish({ live = expected, status = 200, ...site }: Site = {}) {
    const everywhere = Object.fromEntries(headersOf('production', '**')) as OutgoingHttpHeaders
    const forAssets = Object.fromEntries(headersOf('production', '/assets/**')) as OutgoingHttpHeaders
    const server = createServer(({ url = '' }, response) => {
      const own = url.startsWith('/assets/') ? { ...forAssets, ...site.assetHeaders } : site.pageHeaders
      response.writeHead(status, { ...everywhere, ...own })
      const page = site.page ?? '<script src="/assets/index-Ab_1.js"></script>'
      response.end(url === '/version.json' ? JSON.stringify(live) : page)
    })
    servers.push(server)
    await new Promise<void>((done) => {
      server.listen(0, '127.0.0.1', done)
    })
    return `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  }

  const look = async (site?: Site) =>
    verifyLive({ address: await publish(site), expected, hosting: siteOf('production'), patience: 0 })

  it('accepts the version that was published', async () => {
    await expect(look()).resolves.toBeUndefined()
  })

  it.each<[string, Site, string]>([
    ['another version', { live: { ...expected, version: 'v2026.2' } }, 'v2026.2'],
    ['another commit', { live: { ...expected, commit: 'b'.repeat(40) } }, 'bbbb'],
    ['another environment', { live: { ...expected, environment: 'qa' } }, '"qa"'],
    ['an error', { status: 503 }, '503'],
    ['a page without its policy', { pageHeaders: { 'Content-Security-Policy': "default-src '*'" } }, '/sign-in har'],
    ['production hidden from search', { pageHeaders: { 'X-Robots-Tag': 'noindex' } }, 'søgemaskiner'],
    ['files that are fetched each time', { assetHeaders: { 'Cache-Control': 'no-store' } }, 'Cache-Control'],
    ['an empty page', { page: '' }, 'ingen filer'],
  ])('refuses %s', async (_, site, message) => {
    await expect(look(site)).rejects.toThrow(message)
  })

  it('refuses an address nobody answers on', async () => {
    const hosting = siteOf('production')
    const address = 'http://127.0.0.1:9'
    await expect(verifyLive({ address, expected, hosting, patience: 0 })).rejects.toThrow('svarede ikke')
  })

  it('waits while the new version is on its way', async () => {
    const live = { ...expected, version: 'v2025.9' }
    const address = await publish({ live })
    setTimeout(() => Object.assign(live, expected), 100)
    const hosting = siteOf('production')
    await expect(verifyLive({ address, expected, hosting, patience: 20_000, interval: 50 })).resolves.toBeUndefined()
  })

  it('finds the mark of QA', () => {
    expect(headersOf('qa', '**')).toContainEqual(['X-Robots-Tag', 'noindex'])
  })
})
