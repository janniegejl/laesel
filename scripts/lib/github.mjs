// What the workflows on GitHub have in common: asking GitHub, and answering to the person who looks.
import { appendFileSync } from 'node:fs'

/** An expected problem. Its message is in Danish and is all that is shown. */
export class Stop extends Error {}

const PAGE = 100

/**
 * Asks GitHub about this repository. `path` comes after /repos/<owner>/<name>.
 * A 404 gives undefined. Every other error stops the run, so no answer is never taken for "nothing found".
 */
export function createApi({ repository, token, fetch = globalThis.fetch }) {
  async function api(method, path, body) {
    const response = await fetch(`https://api.github.com/repos/${repository}${path}`, {
      method,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
      },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    })
    if (response.status === 404) return undefined
    if (!response.ok) throw new Stop(`GitHub svarede ${response.status} på ${method} ${path}. Kør jobbet igen.`)
    return response.json()
  }

  /** Every page of a list. */
  api.list = async (path) => {
    const all = []
    for (let page = 1; ; page += 1) {
      const found = await api('GET', `${path}?per_page=${PAGE}&page=${page}`)
      if (!found) throw new Stop(`GitHub kender ikke ${path}.`)
      all.push(...found)
      if (found.length < PAGE) return all
    }
  }
  return api
}

/** The settings with these names. A missing one is a mistake in the workflow. */
export function readSettings(...names) {
  const missing = names.filter((name) => !process.env[name])
  if (missing.length > 0) throw new Stop(`Workflowet mangler at give ${missing.join(' og ')} videre.`)
  return names.map((name) => process.env[name])
}

const append = (file, text) => {
  if (file) appendFileSync(file, `${text}\n`)
}

/** A value for the next steps. A line break would let one value set another. */
export function setOutput(name, value) {
  if (/[\r\n]/.test(value)) throw new Stop(`${name} må kun være én linje.`)
  append(process.env.GITHUB_OUTPUT, `${name}=${value}`)
}

/** Shown on the page of the run, and in the log. */
export function writeSummary(text) {
  console.log(text)
  append(process.env.GITHUB_STEP_SUMMARY, `${text}\n`)
}

/** Runs the program in a file under scripts/deploy or scripts/github. */
export async function runProgram(main) {
  try {
    await main()
  } catch (error) {
    const reason = error instanceof Stop ? error.message : `Teknisk fejl: ${error.stack}`
    writeSummary(`❌ ${reason}`)
    process.exitCode = 1
  }
}
