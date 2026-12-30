// The two Firebase projects: the blocks for Google Cloud Shell, the answers that come back, and the file in the app.
import { readFileSync } from 'node:fs'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { Stop } from '../../lib/github.mjs'
import { matches } from './steps.mjs'

export const CONFIG_FILE = 'src/data/firebaseConfig.ts'
export const PROJECT_ID = /^[a-z][a-z\d-]{4,28}[a-z\d]$/

const CLOUD_SHELL = 'https://shell.cloud.google.com/'
const PROVIDER = 'locations/global/workloadIdentityPools/github/providers/laesel-deploy'

const accountOf = (project) => `laesel-deploy@${project}.iam.gserviceaccount.com`
/** A single quote ends the text, stands alone, and begins the text again. */
const quote = (text) => ["'", text.replaceAll("'", "'\\''"), "'"].join('')

/** One block to paste: it saves the script in Cloud Shell and runs it, so its questions do not eat the rest. */
export function cloudShellBlock(name, values) {
  const script = readFileSync(new URL(`../${name}.sh`, import.meta.url), 'utf8')
  const settings = Object.entries(values).map(([key, value]) => `${key}=${quote(String(value))}`)
  return `cat > ~/laesel.sh <<'LAESEL_SLUT'\n${script}LAESEL_SLUT\n${settings.join(' ')} bash ~/laesel.sh\n`
}

/** The line that a block ends with. A terminal may have broken it into several. */
export function readAnswer(text, type) {
  const found = /LAESEL (\{.*\}) SLUT/.exec(text.replaceAll(/[\r\n]/g, ''))?.[1]
  try {
    const answer = JSON.parse(found)
    return answer.type === type ? answer : undefined
  } catch {
    return undefined
  }
}

async function runInCloudShell({ terminal }, { name, values, type }) {
  terminal.copy(cloudShellBlock(name, values))
  terminal.open(CLOUD_SHELL)
  terminal.say('Google Cloud Shell åbner i browseren, og en blok ligger klar på udklipsholderen.')
  terminal.say('Sæt den ind dér (Cmd+V), tryk Enter, og svar på det, den spørger om.')
  for (;;) {
    await terminal.pause('Kopiér til sidst den linje, der begynder med LAESEL og slutter med SLUT.')
    const answer = readAnswer(terminal.paste(), type)
    if (answer) return answer
    terminal.say('Linjen ligger ikke på udklipsholderen. Kopiér den hele, også ordet SLUT.')
  }
}

const APP_CONFIG = {
  apiKey: /^AIza[\w-]{35}$/,
  authDomain: /^[a-z\d-]+\.firebaseapp\.com$/,
  projectId: PROJECT_ID,
  appId: /^1:\d+:web:[\da-f]+$/,
  messagingSenderId: /^\d+$/,
}

/** What goes into the app. Everything comes through a clipboard, so nothing is trusted. */
export function checkProject({ config, address, location, number }, project) {
  const wrong = Object.keys(APP_CONFIG).filter((name) => !APP_CONFIG[name].test(config?.[name] ?? ''))
  if (wrong.length > 0) throw new Stop(`Google gav ikke det ventede for ${wrong.join(' og ')}.`)
  if (config.projectId !== project) throw new Stop(`Svaret er fra ${config.projectId} og ikke fra ${project}.`)
  if (config.authDomain !== `${project}.firebaseapp.com`) throw new Stop(`Login-adressen er ${config.authDomain}.`)
  if (config.messagingSenderId !== number) throw new Stop('Projektets nummer passer ikke med web-appens.')
  if (location !== 'eur3') throw new Stop(`Databasen ligger i ${location} og ikke i eur3.`)
  if (!/^https:\/\/[a-z\d][a-z\d-]*\.web\.app$/.test(address)) throw new Stop(`Adressen ser forkert ud: ${address}`)
  return { config: Object.fromEntries(Object.keys(APP_CONFIG).map((name) => [name, config[name]])), address }
}

/** Fills in one environment. One that is there already is never changed. */
export function writeProject(text, environment, { config, address }) {
  const [before, after] = text.split('export const addressOf')
  const empty = `\n  ${environment}: null,`
  if (!before.includes(empty) || !after?.includes(empty)) {
    throw new Stop(`Der står allerede noget for ${environment} i ${CONFIG_FILE}. Ret den i hånden.`)
  }
  const lines = Object.entries(config).map(([name, value]) => `    ${name}: '${value}',`)
  const filled = before.replace(empty, () => `\n  ${environment}: {\n${lines.join('\n')}\n  },`)
  const withAddress = after.replace(empty, () => `\n  ${environment}: '${address}',`)
  return `${filled}export const addressOf${withAddress}`
}

/** What the file says about each environment: { qa: { config, address }, production: … }. */
export async function readProjects(text) {
  const folder = await mkdtemp(join(tmpdir(), 'laesel-config-'))
  try {
    const file = join(folder, 'config.mts')
    await writeFile(file, text)
    const { firebaseConfig, addressOf } = await import(pathToFileURL(file).href)
    return Object.fromEntries(
      Object.keys(firebaseConfig).map((name) => [name, { config: firebaseConfig[name], address: addressOf[name] }]),
    )
  } finally {
    await rm(folder, { recursive: true, force: true })
  }
}

export async function projectsOnMain(github) {
  const text = await github.fileOnMain(CONFIG_FILE)
  if (!text)
    throw new Stop('Appen ligger ikke på main endnu. Læg den første pull request på main, og kør scriptet igen.')
  return readProjects(text)
}

export async function setUpProject(context, project) {
  const answer = await runInCloudShell(context, {
    ...{ name: 'google-project', type: 'project' },
    values: { PROJEKT: project },
  })
  return checkProject(answer, project)
}

/** Who may ask Google for access. docs/opsaetning.md says what each part keeps out. */
export function accessFor({ environment, repository, id }) {
  const workflow = `${repository}/.github/workflows/deploy.yml@refs/heads/main`
  const isProduction = environment === 'production'
  return {
    BETINGELSE: [
      `assertion.repository_id == '${id}'`,
      `assertion.job_workflow_ref == '${workflow}'`,
      ...(isProduction ? ["assertion.environment == 'production'"] : []),
    ].join(' && '),
    FELTER: [
      'google.subject=assertion.sub',
      'attribute.repository_id=assertion.repository_id',
      'attribute.job_workflow_ref=assertion.job_workflow_ref',
      ...(isProduction ? ['attribute.environment=assertion.environment'] : []),
    ].join(','),
  }
}

/** Anything more than this lets somebody else publish the app, so it must be the same to the letter. */
export function checkAccess(answer, { project, number, id, condition }) {
  const pool = `projects/${number}/locations/global/workloadIdentityPools/github`
  const wanted = {
    project,
    number,
    providers: [{ name: `projects/${number}/${PROVIDER}`, condition }],
    members: [
      {
        role: 'roles/iam.workloadIdentityUser',
        member: `principalSet://iam.googleapis.com/${pool}/attribute.repository_id/${id}`,
      },
    ],
    roles: [`projects/${project}/roles/laeselDeploy`],
    keys: 0,
  }
  const wrong = Object.keys(wanted).filter((name) => !matches(answer[name], wanted[name]))
  if (wrong.length > 0) {
    throw new Stop(
      `Adgangen hos Google er ikke, som den skal være: ${wrong.join(', ')}. Udgiv ikke noget endnu.\n` +
        'Se efter i Google Cloud under IAM, eller følg "Efterse det hele" i docs/opsaetning.md.',
    )
  }
}

export async function giveAccess(context, { environment, config }) {
  const { id } = await context.github.api('GET', '')
  const { projectId: project, messagingSenderId: number } = config
  const access = accessFor({ environment, repository: context.github.repository, id })
  const answer = await runInCloudShell(context, {
    ...{ name: 'google-access', type: 'access' },
    values: { PROJEKT: project, REPO_ID: id, ...access },
  })
  checkAccess(answer, { project, number, id, condition: access.BETINGELSE })
}

/** The four variables of an environment on GitHub. None of them is secret. */
export const variablesOf = ({ config, address }) => ({
  FIREBASE_PROJECT_ID: config.projectId,
  FIREBASE_HOSTING_SITE: new URL(address).hostname.replace('.web.app', ''),
  GOOGLE_WORKLOAD_IDENTITY_PROVIDER: `projects/${config.messagingSenderId}/${PROVIDER}`,
  GOOGLE_SERVICE_ACCOUNT: accountOf(config.projectId),
})
