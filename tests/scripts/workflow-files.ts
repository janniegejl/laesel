import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parse } from 'yaml'
import { repo } from './project'

export interface Job {
  name?: string
  needs?: string | string[]
  if?: string
  uses?: string
  with?: Record<string, unknown>
  permissions?: Record<string, string>
  env?: Record<string, string>
  steps?: {
    run?: string
    'working-directory'?: string
    uses?: string
    with?: Record<string, unknown>
    env?: Record<string, string>
  }[]
}

export const read = (file: string) => readFileSync(join(repo, file), 'utf8')
const workflowOf = (name: string) =>
  parse(read(`.github/workflows/${name}.yml`)) as { on: Record<string, unknown>; jobs: Record<string, Job> }
export const eventsOf = (name: string) => workflowOf(name).on
export const jobsOf = (name: string) => workflowOf(name).jobs

export function jobOf(workflow: string, name: string) {
  const job = jobsOf(workflow)[name]
  if (!job) throw new Error(`${workflow}.yml has no job ${name}`)
  return job
}

export const commandsOf = (job: Job) => (job.steps ?? []).map(({ run }) => run)

/** Every job in every workflow, also in one that is added later. */
export const allJobs = () =>
  readdirSync(join(repo, '.github/workflows')).flatMap((file) => Object.values(jobsOf(file.replace(/\.yml$/, ''))))
