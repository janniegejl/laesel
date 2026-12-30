// Lars' part of the setup: the Firebase projects, a public repository, the transfer, the new owner and Google's
// access. Run it in Terminal: node scripts/start/setup-lars.mjs. With --show it only tells what is missing.
// Claude may not run it: .claude/hooks/lib/commands.mjs and requireHuman() both refuse.
import { spawnSync } from 'node:child_process'
import { PRIVATE } from '../checks/public-content.mjs'
import { Stop, runProgram } from '../lib/github.mjs'
import { projectRoot } from '../lib/tools.mjs'
import { changeThroughPullRequest, filesWithOwner, ownerInWorkflows } from './lib/changes.mjs'
import { CONFIG_FILE, PROJECT_ID, giveAccess, projectsOnMain, setUpProject, writeProject } from './lib/firebase.mjs'
import { createGitHub } from './lib/gh.mjs'
import { beforeOwners, noSecretsFound } from './lib/locks.mjs'
import { runSteps, showSteps } from './lib/steps.mjs'
import { createTerminal, requireHuman } from './lib/terminal.mjs'

const ENVIRONMENTS = ['qa', 'production']
const FIREBASE_CONSOLE = 'https://console.firebase.google.com/'
const nameOf = { qa: 'QA', production: 'produktion' }

async function askForProjects(context) {
  const { terminal } = context
  const present = await projectsOnMain(context.github)
  const made = {}
  for (const environment of ENVIRONMENTS.filter((name) => !present[name].config)) {
    terminal.say(`\nFirebase-projektet til ${nameOf[environment]}`)
    terminal.open(FIREBASE_CONSOLE)
    terminal.say('Opret projektet på siden, der åbner. Bliv på gratisplanen, og slå Gemini og Analytics fra.')
    const project = await terminal.askUntil(
      'Projektets id (står under Project settings):',
      PROJECT_ID,
      'Et projekt-id har små bogstaver, tal og bindestreger, for eksempel laesel-qa.',
    )
    if (Object.values(made).some(({ config }) => config.projectId === project)) {
      throw new Stop('QA og produktion skal være to forskellige projekter.')
    }
    made[environment] = await setUpProject(context, project)
  }
  return made
}

const firebase = {
  title: 'Firebase-projekterne står i appen',
  async isDone({ github }) {
    const projects = await projectsOnMain(github)
    return ENVIRONMENTS.every((name) => projects[name]?.config && projects[name].address)
  },
  run: (context) =>
    changeThroughPullRequest(context, {
      branch: 'work/firebase-projects',
      title: 'Forbind appen med Firebase',
      message: 'feat: connect the app to its Firebase projects',
      body: 'Lægger web-opsætning og adresse for QA og produktion ind. Nøglerne i filen er offentlige: `firestore.rules` beskytter data.',
      waitFor: 'Læs pull requesten, og læg den på main, når "Klar til main" er grøn.',
      async makeFiles() {
        let text = await context.github.fileOnMain(CONFIG_FILE)
        for (const [name, project] of Object.entries(await askForProjects(context))) {
          text = writeProject(text, name, project)
        }
        return { [CONFIG_FILE]: text }
      },
    }),
}

const owners = {
  title: 'Jannie er ejer af Firebase-projekterne',
  isUnseen: true,
  isDone: ({ confirmed }) => confirmed.has('owners'),
  async run({ github, terminal, confirmed }) {
    const projects = await projectsOnMain(github)
    for (const { config } of ENVIRONMENTS.map((name) => projects[name])) {
      const page = `${FIREBASE_CONSOLE}project/${config.projectId}/settings/iam`
      terminal.open(page)
      await terminal.pause(
        `${page}\nTryk Add member, skriv Jannies Google-adresse, og vælg Owner. Hun skal sige ja i en mail.`,
      )
    }
    confirmed.add('owners')
  },
}

const NOREPLY = /(@users\.noreply\.github\.com|^noreply@[\w.-]+)$/

/** What can never be taken back once everybody can read it. */
async function lookForPrivate({ github, git, terminal }) {
  const problems = []
  const lists = { Webhooks: 'hooks', 'Deploy keys': 'keys' }
  for (const [name, path] of Object.entries(lists)) {
    const found = await github.api('GET', path)
    if (!found) problems.push(`${name} kunne ikke ses.`)
    else if (found.length > 0) problems.push(`${name} er ikke tom.`)
  }
  for (const app of ['actions', 'dependabot']) {
    const found = await github.api('GET', `${app}/secrets`)
    if (!found) problems.push(`Secrets under ${app} kunne ikke ses.`)
    else if (found.total_count > 0) problems.push(`Der ligger secrets under ${app}.`)
  }
  const pulls = (await github.api('GET', 'pulls?state=open&per_page=100')) ?? []
  for (const { number, title } of pulls) problems.push(`Pull request ${number} er åben: ${title}`)
  git('fetch', '--all', '--tags', '--quiet')
  // Everybody can fetch these too, also after the branch is deleted or written over. The checks read them from here.
  git('fetch', '--quiet', 'origin', '+refs/pull/*/head:refs/remotes/pull/*')
  if (git('log', '--all', '--oneline', '--', `${PRIVATE}/`)) problems.push(`Mappen ${PRIVATE}/ findes i historikken.`)
  const people = [...new Set(git('log', '--all', '--format=%ae%n%ce').split('\n'))]
  const open = people.filter((address) => address && !NOREPLY.test(address))
  if (open.length > 0) problems.push(`Disse mailadresser bliver offentlige: ${open.join(', ')}`)
  if (problems.length > 0) throw new Stop(`Repoet kan ikke gøres offentligt endnu:\n- ${problems.join('\n- ')}`)
  const names = [...new Set(git('log', '--all', '--format=%an%n%cn').split('\n'))].filter(Boolean)
  terminal.say('Ingen secrets, webhooks, åbne pull requests, private noter eller mailadresser fundet.')
  terminal.say(`Disse navne står i historikken og bliver offentlige: ${names.join(', ')}`)
}

async function confirmByName({ terminal }, text, name) {
  terminal.say(text)
  const answer = await terminal.ask(`Skriv ${name} for at gå videre:`)
  if (answer !== name) throw new Stop('Stoppet. Intet er ændret.')
}

const isPublic = {
  title: 'Repoet er offentligt',
  isDone: async ({ github }) => (await github.api('GET', '')).visibility === 'public',
  async run(context) {
    const { github, terminal, runChecks } = context
    await lookForPrivate(context)
    terminal.say('Nu kører alle kontroller, også på hele historikken. Det tager nogle minutter.')
    if (!runChecks()) throw new Stop('Kontrollerne er ikke grønne. Ret det, de siger, og kør scriptet igen.')
    await terminal.pause(
      `Læs selv det igennem, som ingen kontrol kan bedømme: ${github.page('/actions')}, teksterne i alle pull\n` +
        'requests og issues, docs/superpowers/ og scripts/practice-books.mjs.',
    )
    await confirmByName(
      context,
      '\nNu bliver koden, hele historikken, loggene og alle issues synlige for alle. Det kan ikke gøres om:\n' +
        'Det, nogen har kopieret, kan ikke kaldes tilbage.',
      github.repository,
    )
    await github.api('PATCH', '', { visibility: 'public' })
  },
}

const GITHUB_NAME = /^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?$/i

const transferred = {
  title: 'Repoet er flyttet til Jannie',
  isDone: ({ github, me }) => github.owner() !== me.login,
  async run(context) {
    const { github, terminal } = context
    const pulls = await github.api('GET', 'pulls?state=open')
    if (pulls.length > 0) throw new Stop(`Luk eller færdiggør de åbne pull requests først: ${github.page('/pulls')}`)
    const name = await terminal.askUntil(
      'Jannies brugernavn på GitHub:',
      GITHUB_NAME,
      'Sådan ser et brugernavn ikke ud.',
    )
    const account = await github.api('GET', `/users/${name}`)
    if (account?.type !== 'User') throw new Stop(`GitHub kender ikke en person, der hedder ${name}.`)
    if (await github.api('GET', `/repos/${account.login}/laesel`)) {
      throw new Stop(`${account.login} har allerede et repo, der hedder laesel.`)
    }
    const text = `\n${github.repository} flyttes til ${account.login} (${account.name ?? 'uden navn'}, ${account.html_url}).`
    await confirmByName(context, `${text}\nDerefter kan kun Jannie ændre indstillingerne.`, account.login)
    await github.api('POST', 'transfer', { new_owner: account.login })
    while (github.owner() !== account.login) {
      await terminal.pause('Jannie har fået en mail fra GitHub og skal sige ja i den inden for et døgn.')
      const { full_name: now } = await github.api('GET', '')
      github.repository = now
    }
  },
}

const addressOnThisMac = {
  title: 'Projektet her på Mac’en peger på den nye ejer',
  isDone: ({ github, git }) => git('remote', 'get-url', 'origin').includes(`${github.repository}.git`),
  run({ github, git }) {
    const start = git('remote', 'get-url', 'origin').startsWith('git@') ? 'git@github.com:' : 'https://github.com/'
    git('remote', 'set-url', 'origin', `${start}${github.repository}.git`)
  },
}

const newOwner = {
  title: 'Workflows og CODEOWNERS kender den nye ejer',
  isDone: async ({ github }) => (await ownerInWorkflows(github)) === github.owner(),
  async run(context) {
    const { github } = context
    const old = await ownerInWorkflows(github)
    await changeThroughPullRequest(context, {
      branch: 'work/new-owner',
      title: 'Ret ejeren efter flytningen',
      message: 'chore: name the new owner in workflows and CODEOWNERS',
      body: `Workflows kalder nu \`${github.owner()}/laesel\`, og beskyttede filer skal godkendes af den anden af os to.`,
      waitFor: 'Jannie lægger den på main, når "Klar til main" er grøn. Hendes script viser hende den også.',
      makeFiles: () => filesWithOwner(github, old, github.owner()),
    })
  },
}

/** Without its locks the condition about the environment is worth nothing. */
async function waitForEnvironment({ github, terminal }, environment) {
  for (;;) {
    const found = await github.api('GET', `environments/${environment}`)
    const isLimited = found?.deployment_branch_policy?.custom_branch_policies === true
    const isReviewed = found?.protection_rules?.some(({ type }) => type === 'required_reviewers')
    if (isLimited && (environment === 'qa' || (isReviewed && found.can_admins_bypass !== true))) return
    await terminal.pause(`Miljøet ${environment} er ikke klar. Jannie skal køre sit script først.`)
  }
}

const accessTo = (environment) => ({
  title: `GitHub må udgive til ${nameOf[environment]}`,
  // Only Google knows. That Jannie has set the variables does not show that the access is right.
  isUnseen: true,
  isDone: ({ confirmed }) => confirmed.has(environment),
  async run(context) {
    await waitForEnvironment(context, environment)
    const projects = await projectsOnMain(context.github)
    await giveAccess(context, { environment, config: projects[environment].config })
    context.confirmed.add(environment)
  },
})

export const steps = [
  firebase,
  owners,
  isPublic,
  // After the transfer only Jannie can see and set them, and her script does it.
  ...[...beforeOwners, noSecretsFound].map((step) => ({
    ...step,
    applies: ({ github, me }) => github.owner() === me.login,
  })),
  transferred,
  addressOnThisMac,
  {
    title: 'Jannie har sin linje',
    isUnseen: true,
    isDone: ({ confirmed }) => confirmed.has('line'),
    run({ github, terminal, confirmed }) {
      terminal.say('Kør denne linje i Terminal på Jannies Mac. Lad begge scripts være åbne: de venter på hinanden.\n')
      terminal.say(jannieLine(github.repository))
      confirmed.add('line')
    },
  },
  newOwner,
  ...ENVIRONMENTS.map(accessTo),
]

export const jannieLine = (repository) =>
  `curl -fsSL https://raw.githubusercontent.com/${repository}/main/scripts/start/setup-jannie.sh -o /tmp/laesel.sh && LAESEL_OWNER=${repository.split('/')[0]} bash /tmp/laesel.sh`

function createGit() {
  return (...args) => {
    const { status, stdout, stderr } = spawnSync('git', args, { cwd: projectRoot, encoding: 'utf8' })
    if (status !== 0) throw new Stop(`git ${args[0]} gik ikke: ${stderr.trim()}`)
    return stdout.trim()
  }
}

async function main() {
  requireHuman()
  const args = process.argv.slice(2)
  if (args.some((arg) => arg !== '--show')) throw new Stop('Brug scriptet uden valg, eller med --show for kun at se.')
  const git = createGit()
  const repository = /github\.com[/:]([^/]+\/[^/]+?)(?:\.git)?$/.exec(git('remote', 'get-url', 'origin'))?.[1]
  if (!repository) throw new Stop('Projektet peger ikke på GitHub.')
  const github = createGitHub({ repository })
  const terminal = createTerminal()
  const found = await github.api('GET', '')
  if (!found) throw new Stop(`GitHub viser ikke ${repository}. Er du logget ind? Se efter med: gh auth status`)
  // GitHub sends an old address on to the new one.
  github.repository = found.full_name
  const runChecks = () =>
    spawnSync(process.execPath, ['scripts/check.mjs', '--all'], { cwd: projectRoot, stdio: 'inherit' }).status === 0
  const context = { github, terminal, git, runChecks, me: await github.api('GET', '/user'), confirmed: new Set() }
  if (args.includes('--show')) {
    await showSteps(steps, context)
    return
  }
  await runSteps(steps, context)
  terminal.say('\nFærdig hos dig. Jannies script gør resten. Tag så forsøgene i docs/flytning.md, afsnit 8.')
}

if (import.meta.main) await runProgram(main)
