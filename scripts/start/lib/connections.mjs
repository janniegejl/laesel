// What the workflows on GitHub need to know: SonarQube and the two Firebase projects.
import { Stop } from '../../lib/github.mjs'
import { projectsOnMain, variablesOf } from './firebase.mjs'
import { matches } from './steps.mjs'

const SONAR = 'https://sonarcloud.io/'
const SONAR_NAMES = ['SONAR_PROJECT_KEY', 'SONAR_ORGANIZATION']
const SECRET = 'SONAR_TOKEN'
/** Pull requests from Dependabot only get the secrets on its own list. */
const APPS = ['actions', 'dependabot']

/** `place`: the whole repository, or one environment. */
const placeOf = (environment) => (environment ? `environments/${environment}/variables` : 'actions/variables')

async function setVariables(github, values, environment) {
  const place = placeOf(environment)
  for (const [name, value] of Object.entries(values)) {
    const found = await github.api('GET', `${place}/${name}`)
    if (!found) await github.api('POST', place, { name, value })
    else if (found.value !== value) await github.api('PATCH', `${place}/${name}`, { name, value })
  }
}

async function readVariables(github, names, environment) {
  const found = {}
  for (const name of names) found[name] = (await github.api('GET', `${placeOf(environment)}/${name}`))?.value
  return found
}

function setSecret(github, name, value) {
  for (const app of APPS) {
    // The value goes in as text and not as an argument, which other programs on the Mac could read.
    const args = ['secret', 'set', name, '--app', app, '--repo', `github.com/${github.repository}`]
    const { status, stderr } = github.gh(args, { input: value })
    if (status !== 0) throw new Stop(`Kunne ikke gemme ${name} til ${app}.\nTeknisk detalje: ${stderr.trim()}`)
  }
}

export const sonar = {
  title: 'SonarQube er koblet på',
  async isDone({ github, confirmed }) {
    if (confirmed.has('no sonar')) return true
    const variables = await readVariables(github, SONAR_NAMES)
    if (!SONAR_NAMES.every((name) => variables[name])) return false
    for (const app of APPS) if (!(await github.api('GET', `${app}/secrets/${SECRET}`))) return false
    return true
  },
  async run({ github, terminal, confirmed }) {
    if (!(await terminal.confirm('Skal SonarQube kobles på nu? Det kan også vente.'))) {
      confirmed.add('no sonar')
      return
    }
    terminal.open(SONAR)
    await terminal.pause(
      'Følg trin 1-4 under "SonarQube Cloud" i docs/flytning.md på siden, der åbnede. Lars laver nøglen dér,\n' +
        'og den må kun gives videre i jeres fælles adgangskodeboks.',
    )
    const hint = 'Kun bogstaver, tal og tegnene - _ . :'
    const project = await terminal.askUntil('Project Key (står under Information):', /^[\w.:-]+$/, hint)
    const organization = await terminal.askUntil('Organization Key (samme sted):', /^[\w.:-]+$/, hint)
    const key = await terminal.askSecret('Nøglen fra SonarQube:')
    terminal.copy('')
    if (!/^\S{20,}$/.test(key)) throw new Stop('Det ligner ikke en nøgle fra SonarQube.')
    setSecret(github, SECRET, key)
    // Last, since they are what switches the job on.
    await setVariables(github, { SONAR_PROJECT_KEY: project, SONAR_ORGANIZATION: organization })
  },
}

const NAMES = { qa: 'QA', production: 'produktion' }

/** A project that is not in the app yet is left out, and the script can be run again. */
export const publishing = (environment) => ({
  title: `Miljøet ${environment} ved, hvor der udgives`,
  applies: async ({ github }) => Boolean((await projectsOnMain(github))[environment].config),
  async isDone({ github, confirmed }) {
    if (confirmed.has(`later ${environment}`)) return true
    const wanted = variablesOf((await projectsOnMain(github))[environment])
    return matches(await readVariables(github, Object.keys(wanted), environment), wanted)
  },
  async run({ github, terminal, confirmed }) {
    const question = `Viser Lars' script "✓ GitHub må udgive til ${NAMES[environment]}"?`
    if (!(await terminal.confirm(question))) {
      confirmed.add(`later ${environment}`)
      terminal.say('Så venter det. Kør linjen igen, når det gør.')
      return
    }
    await setVariables(github, variablesOf((await projectsOnMain(github))[environment]), environment)
  },
})
