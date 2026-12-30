// Whoever can sign in to SonarQube can accept a finding there, and then it no longer counts. So every
// finding that is accepted, rejected or put off must also be in sonar-accepted.json, which needs an approval.
// The program and the list are taken from main, so a change cannot accept its own findings.
// Runs on GitHub after SonarQube, and not in the check program: it needs SonarQube's answer.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Stop, readSettings, runProgram } from '../lib/github.mjs'
import { projectRoot } from '../lib/tools.mjs'

const PAGE = 500
const FILE = 'sonar-accepted.json'

/** `where` is { pullRequest } or { branch }. */
export async function findAccepted({ project, where, token, fetch = globalThis.fetch }) {
  async function search(path, list, filter) {
    const all = []
    for (let page = 1; ; page += 1) {
      const query = new URLSearchParams({ ...filter, ...where, ps: PAGE, p: page })
      const response = await fetch(`https://sonarcloud.io/api/${path}/search?${query}`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(30_000),
      })
      const answer = response.ok ? await response.json() : undefined
      if (!Array.isArray(answer?.[list]) || typeof answer.paging?.total !== 'number') {
        throw new Stop(`SonarQube svarede ikke på, hvilke fund der er accepteret (${path}: ${response.status}).`)
      }
      all.push(...answer[list])
      if (page * PAGE >= answer.paging.total) return all
    }
  }
  // For an unknown project the first says "none" and only the second says that it does not exist.
  const [issues, hotspots] = await Promise.all([
    search('issues', 'issues', { componentKeys: project, issueStatuses: 'ACCEPTED,FALSE_POSITIVE,DEFERRED' }),
    search('hotspots', 'hotspots', { projectKey: project, status: 'REVIEWED' }),
  ])
  const inProject = (component) => component.slice(component.indexOf(':') + 1)
  return [
    ...issues.map(({ rule, component, message }) => ({ rule, file: inProject(component), message })),
    ...hotspots.map(({ ruleKey, component, message }) => ({ rule: ruleKey, file: inProject(component), message })),
  ]
}

const keyOf = ({ rule, file, message }) => JSON.stringify([rule, file, message])

/** What is accepted in SonarQube and not in the list. Two alike need two lines. */
export function findUnknown(accepted, known) {
  const left = known.map(keyOf)
  return accepted.filter((finding) => {
    const index = left.indexOf(keyOf(finding))
    if (index >= 0) left.splice(index, 1)
    return index < 0
  })
}

export function readKnown(root = projectRoot) {
  const known = JSON.parse(readFileSync(join(root, FILE), 'utf8'))
  if (!known.every(({ rule, file, message, reason }) => rule && file && message && reason)) {
    throw new Stop(`Alle linjer i ${FILE} skal have rule, file, message og reason.`)
  }
  return known
}

if (import.meta.main) {
  await runProgram(async () => {
    const [project, token] = readSettings('SONAR_PROJECT_KEY', 'SONAR_TOKEN')
    const pullRequest = process.env.PULL_REQUEST
    const where = pullRequest ? { pullRequest } : { branch: 'main' }
    const unknown = findUnknown(await findAccepted({ project, where, token }), readKnown())
    if (unknown.length === 0) return
    const lines = unknown.map(({ rule, file, message }) => `- ${file}: ${message} (${rule})`)
    throw new Stop(
      `Fund er accepteret eller afvist i SonarQube uden at stå i ${FILE}:\n\n${lines.join('\n')}\n\n` +
        'Ret fundet i koden, eller åbn det igen i SonarQube. Skal det accepteres, så skriv det i filen med en grund, og læg den ændring på main først, i sin egen pull request.',
    )
  })
}
