import { afterAll, describe, expect, it } from 'vitest'
import { run as workflowLocks } from '../../scripts/checks/workflow-locks.mjs'
import { createProject, removeProjects, repo } from './project'
import { jobOf } from './workflow-files'

afterAll(removeProjects)

// Not written as it stands in the workflow, where it would look like a mistake in this file.
const inputCommit = ['$', '{{ inputs.commit }}'].join('')

describe('deploy.yml', () => {
  const job = (name: string) => jobOf('deploy', name)

  it('judges the commit with the program from main, before anything else', () => {
    expect(job('verify').steps?.[0]?.with).toMatchObject({ ref: 'refs/heads/main', 'fetch-depth': 0 })
    expect(job('verify').needs).toBeUndefined()
    for (const name of ['checks', 'build']) expect(job(name).needs).toBe('verify')
  })

  it('makes a draft only of what is in QA', () => {
    const condition = "{{ !cancelled() && needs.deploy.result == 'success' && needs.deploy.outputs.address != '' }}"
    expect(jobOf('qa', 'draft').if).toBe(['$', condition].join(''))
  })

  it('is only lenient about new holes when an earlier release is put back', () => {
    const answers = ['qa', 'production', 'rollback'].map((name) => jobOf(name, 'deploy').with?.rollback)
    expect(answers).toEqual([false, false, true])
    expect(job('checks').with?.rollback).toBe(['$', '{{ inputs.rollback }}'].join(''))
  })

  it('installs nothing but the locked folder where Google can be asked for access', () => {
    const steps = job('deploy').steps ?? []
    const installs = steps.filter(({ run }) => run?.includes('npm '))
    expect(installs.map((step) => step['working-directory'])).toEqual(['scripts/firebase-tools'])
    const program = 'scripts/firebase-tools/node_modules/firebase-tools/lib/bin/firebase.js'
    expect(job('deploy').env?.FIREBASE).toBe(program)
  })

  it('publishes only after every check on the same commit', () => {
    expect(job('deploy').needs).toEqual(['verify', 'checks', 'build'])
    // Without all three it could run after a red check. Without the condition, a skipped check would skip it.
    const results = ['verify', 'checks', 'build'].map((name) => `needs.${name}.result == 'success'`)
    expect(job('deploy').if).toBe(['$', `{{ !cancelled() && ${results.join(' && ')} }}`].join(''))
    expect(job('checks')).toMatchObject({
      uses: './.github/workflows/checks.yml',
      with: { commit: inputCommit },
    })
    const checkouts = ['build', 'deploy'].map((name) => job(name).steps?.[0]?.with?.ref)
    expect(checkouts).toEqual([inputCommit, inputCommit])
  })
})

describe('workflow-locks', () => {
  const call = (owner = 'larsbaunwall', ref = 'main') => `on: push
permissions: { contents: read }
jobs:
  deploy:
    permissions: { id-token: write }
    uses: ${owner}/laesel/.github/workflows/deploy.yml@${ref}
`
  const deploy = `on: workflow_call
permissions: { contents: read }
jobs:
  deploy: { permissions: { id-token: write }, runs-on: ubuntu-latest, steps: [] }
`
  const good = {
    '.github/workflows/qa.yml': call(),
    '.github/workflows/production.yml': call(),
    '.github/workflows/rollback.yml': call(),
    '.github/workflows/deploy.yml': deploy,
  }
  const check = async (changes: Record<string, string>, repositoryOwner?: string) => {
    const findings = await workflowLocks({ root: createProject({ ...good, ...changes }), repositoryOwner })
    return findings.map(({ file, message }: { file: string; message: string }) => `${file}: ${message}`).join('\n')
  }

  it('accepts the project as it is', async () => {
    expect(await workflowLocks({ root: repo, repositoryOwner: undefined })).toEqual([])
    expect(await check({}, 'larsbaunwall')).toBe('')
  })

  it.each([
    ['another job in deploy.yml', deploy.replace('deploy:', 'build:'), 'deploy.yml'],
    ['a job in checks.yml', deploy, 'checks.yml'],
    ['a new workflow that calls deploy.yml', call(), 'extra.yml'],
    ['a branch’s own deploy.yml', call('larsbaunwall', 'work/x'), 'qa.yml'],
    ['every job in a file', deploy.replace('contents: read', 'id-token: write'), 'deploy.yml'],
    ['all rights at once', deploy.replace('{ contents: read }', 'write-all'), 'deploy.yml'],
    ['no limits', deploy.replace('permissions: { contents: read }\n', ''), 'deploy.yml'],
  ])('refuses access to Google for %s', async (_, content, name) => {
    expect(await check({ [`.github/workflows/${name}`]: content })).toContain(`${name}: `)
  })

  it('says what to correct when the project has a new owner', async () => {
    const found = await check({}, 'somebody')
    expect(found.match(/Ret ejeren i tre workflows/g)).toHaveLength(3)
    expect(found).toContain('somebody/laesel/.github/workflows/deploy.yml@main')
  })

  it.each(['pull_request_target', '[push, workflow_run]', '{ pull_request_target: { types: [opened] } }'])(
    'refuses the event %s',
    async (event) => {
      const file = { '.github/workflows/x.yml': `on: ${event}\npermissions: {}\njobs: {}\n` }
      expect(await check(file)).toContain('ingen har godkendt')
    },
  )

  it('refuses a cache', async () => {
    const file = { '.github/workflows/x.yml': 'on: push\npermissions: {}\njobs: {}\n# with: { cache: npm }\n' }
    expect(await check(file)).toContain('mellem kørsler')
  })
})
