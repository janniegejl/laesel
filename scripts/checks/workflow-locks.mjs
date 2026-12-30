// What keeps the way to the real users closed in .github/workflows/, and what actionlint and zizmor
// cannot know about this project. Google's own conditions are described in docs/opsaetning.md.
import { parse as parseYaml } from 'yaml'
import { lineOf, listFiles, readText } from '../lib/files.mjs'

const FOLDER = '.github/workflows/'
const DEPLOY = `${FOLDER}deploy.yml`
const CALLERS = ['qa.yml', 'production.yml', 'rollback.yml'].map((name) => FOLDER + name)
// Always the file on main, with the owner in front.
const DEPLOY_ON_MAIN = /^([\w.-]+)\/[\w.-]+\/\.github\/workflows\/deploy\.yml@main$/
// They run the workflow from main, with its rights, for a change that nobody has approved.
const FORBIDDEN_EVENTS = ['pull_request_target', 'workflow_run']

/** The events may be a name, a list or an object. */
function eventsOf({ on }) {
  if (typeof on === 'string') return [on]
  return Array.isArray(on) ? on : Object.keys(on ?? {})
}

const isOpen = (permissions) => typeof permissions === 'string' && permissions !== 'read-all'

const mayAskGoogle = (file, name, job) =>
  // Whoever calls a workflow has to pass the right on. A job that calls one has no steps of its own.
  (file === DEPLOY && name === 'deploy') || (CALLERS.includes(file) && DEPLOY_ON_MAIN.test(job.uses))

function checkPermissions(file, workflow) {
  const all = { '': workflow, ...workflow.jobs }
  return Object.entries(all).flatMap(([name, { permissions, ...job }]) => {
    if (name === '' && (permissions === undefined || isOpen(permissions) || permissions?.['id-token'])) {
      return ['Skriv permissions øverst i filen med det mindste, der er brug for: contents: read.']
    }
    if (isOpen(permissions)) return [`Jobbet ${name} må ikke få alle rettigheder.`]
    if (permissions?.['id-token'] === undefined || mayAskGoogle(file, name, job)) return []
    return [`id-token giver adgang til Google og må kun stå på jobbet deploy i deploy.yml. Fjern det fra ${name}.`]
  })
}

/** The owner stands in the address of deploy.yml. GitHub does not forward it when the project moves. */
function checkOwner(files, repositoryOwner) {
  const wrong = CALLERS.filter((file) => {
    const calls = Object.values(files.get(file)?.jobs ?? {}).filter(({ uses }) => uses?.includes('deploy.yml'))
    const owners = calls.map(({ uses }) => DEPLOY_ON_MAIN.exec(uses)?.[1])
    return calls.length !== 1 || !owners[0] || (repositoryOwner && owners[0] !== repositoryOwner)
  })
  const address = `${repositoryOwner ?? '<ejer>'}/laesel/${DEPLOY}@main`
  const message = `Ret ejeren i tre workflows (qa.yml, production.yml og rollback.yml) og i .github/zizmor.yml. Adressen skal være: ${address}`
  return wrong.map((file) => ({ file, message }))
}

/** `repositoryOwner` is only known on GitHub. */
export async function run({ root, repositoryOwner = process.env.GITHUB_REPOSITORY_OWNER }) {
  const names = (await listFiles(root)).filter((file) => file.startsWith(FOLDER) && /\.ya?ml$/.test(file))
  const files = new Map()
  const findings = []
  for (const file of names) {
    const text = await readText(root, file)
    const workflow = parseYaml(text)
    files.set(file, workflow)
    const add = (message) => findings.push({ file, message })
    checkPermissions(file, workflow).forEach(add)
    for (const event of eventsOf(workflow).filter((name) => FORBIDDEN_EVENTS.includes(name))) {
      add(`${event} kører med projektets rettigheder på kode, ingen har godkendt. Brug pull_request.`)
    }
    // What is saved from one branch could be used by the next release.
    for (const { index } of text.matchAll(/actions\/cache\b|(?<![\w-])cache:/g)) {
      const message = 'Gem intet mellem kørsler: det kan forgifte en udgivelse.'
      findings.push({ file, line: lineOf(text, index), message })
    }
  }
  return [...findings, ...checkOwner(files, repositoryOwner)]
}
