// The first thing in every deploy, before anything can ask Google for access: may this commit go there?
// deploy.yml runs it from main and never from the commit it looks at, which could have changed it.
import { projectRoot } from '../lib/tools.mjs'
import { git } from '../lib/files.mjs'
import { Stop, createApi, readSettings, runProgram, setOutput, writeSummary } from '../lib/github.mjs'
import { findRelease, requireVersion } from '../lib/releases.mjs'

const ENVIRONMENTS = ['qa', 'production']
// The job in qa.yml that only runs when the version was published to QA and answered there.
const LAST_JOB_IN_QA = 'Release-kladden'
// The job in deploy.yml, as production.yml calls it, and its step that sees the version with the users.
const JOB_IN_PRODUCTION = 'Produktion / Udgiv'
const LAST_STEP_IN_PRODUCTION = 'Se efter på adressen'

/**
 * The commits that main itself has pointed at. A merge also brings the steps on the way from the branch, and
 * nothing has been checked on those: a check that was red there is not seen by anybody.
 */
async function isOnMain(root, commit) {
  const commits = await git(root, 'rev-list', '--first-parent', 'refs/remotes/origin/main')
  return commits.split('\n').includes(commit)
}

/**
 * Asks for the runs and not for GitHub's list of deployments: a rollback in QA is on that list as if the newest
 * commit on main had been published, and so is a run before Firebase was set up.
 *
 * The answer is 'green', 'not green' or 'no runs'.
 */
async function askRuns(api, { workflow, event, branch, commit, isProof }) {
  const query = `event=${event}&branch=${branch}&head_sha=${commit}&per_page=100`
  const found = await api('GET', `/actions/workflows/${workflow}/runs?${query}`)
  const runs = (found?.workflow_runs ?? []).filter(
    (run) => run.head_sha === commit && run.head_branch === branch && run.event === event,
  )
  for (const { id } of runs) {
    // Every attempt counts, since one that is run again may not list the jobs that were green before it.
    const answer = await api('GET', `/actions/runs/${id}/jobs?filter=all&per_page=100`)
    if (answer?.jobs.some(isProof)) return 'green'
  }
  return runs.length > 0 ? 'not green' : 'no runs'
}

const askQa = (api, commit) =>
  askRuns(api, {
    ...{ workflow: 'qa.yml', event: 'push', branch: 'main', commit },
    isProof: ({ name, conclusion }) => name === LAST_JOB_IN_QA && conclusion === 'success',
  })

/** The job is green too when nothing was published, so the step that saw the version at the address is the proof. */
const askProduction = (api, commit, version) =>
  askRuns(api, {
    ...{ workflow: 'production.yml', event: 'release', branch: version, commit },
    isProof: ({ name, steps }) =>
      name === JOB_IN_PRODUCTION &&
      steps?.some((step) => step.name === LAST_STEP_IN_PRODUCTION && step.conclusion === 'success'),
  })

// GitHub keeps its runs for 90 days in a public repository and cannot be asked to keep them longer.
const TIME_KEPT = 85 * 86_400_000

/** The date on a commit on main is set by GitHub when the pull request is merged, so nobody can choose it. */
const readDate = async (root, commit) => Number(await git(root, 'show', '--no-patch', '--format=%ct', commit)) * 1000

/** Throws when the commit may not be published there. */
export async function verifyVersion({ api, root, environment, commit, version, isRollback = false, now = Date.now() }) {
  if (!ENVIRONMENTS.includes(environment)) throw new Stop(`Miljøet skal være ${ENVIRONMENTS.join(' eller ')}.`)
  if (!/^[\da-f]{40}$/.test(commit)) throw new Stop('commit skal være det fulde nummer på 40 tegn.')
  requireVersion(version)
  const short = commit.slice(0, 7)
  if (!(await isOnMain(root, commit))) {
    throw new Stop(
      `${short} ligger ikke på main, eller det er kun et skridt undervejs i en pull request. Det bliver ikke udgivet.`,
    )
  }
  if (environment !== 'production') return
  const release = await findRelease({ api, root, version })
  if (release.commit !== commit) {
    throw new Stop(`Releasen ${version} peger på et andet commit end ${short}.`)
  }
  const committed = await readDate(root, commit)
  const isDeleted = (answer, since) => isRollback && answer === 'no runs' && now - since > TIME_KEPT

  const qa = await askQa(api, commit)
  // Released later than that, nobody could see any longer that it had been in QA, so it was not let out then.
  const wasSeenThen = release.publishedAt - committed < TIME_KEPT
  if (qa !== 'green' && !(isDeleted(qa, committed) && wasSeenThen)) {
    throw new Stop(
      `${version} (${short}) har ikke været i QA, så den bliver ikke udgivet til brugerne. ` +
        'Se under Actions, om QA er rød eller stadig i gang for netop det commit. Er den rød, så ret fejlen, eller kør den igen, og prøv versionen i QA. Kør derefter denne kørsel igen. Er versionen over tre måneder gammel, så læg en lille ændring på main, og udgiv den nye kladde.',
    )
  }
  if (!isRollback) return

  const production = await askProduction(api, commit, version)
  if (production !== 'green' && !isDeleted(production, release.publishedAt)) {
    throw new Stop(
      `${version} (${short}) har ikke været ude hos brugerne, så der er intet at rulle tilbage til. ` +
        'Vælg en release, hvis kørsel under Actions → Produktion er grøn.',
    )
  }
  const missing = [qa !== 'green' && 'i QA', production !== 'green' && 'hos brugerne'].filter(Boolean)
  if (missing.length > 0) {
    writeSummary(
      `GitHub har slettet kørslen fra dengang, ${version} kom ${missing.join(' og ')}. Se efter på listen over releases, at det er den rigtige version, og at den har været ude, før du godkender.`,
    )
  }
}

/**
 * False when the environment is not made yet. A job that names a missing environment makes GitHub create it
 * without any protection, so this has to be asked first.
 */
export async function isEnvironmentReady({ api, environment }) {
  const found = await api('GET', `/environments/${environment}`)
  if (!found) return false
  const needsApproval = found.protection_rules?.some(
    ({ type, reviewers }) => type === 'required_reviewers' && reviewers?.length > 0,
  )
  if (environment === 'production' && !needsApproval) {
    throw new Stop(
      'Miljøet production kræver ikke et menneskes godkendelse, så der udgives ikke. ' +
        'Sæt "Required reviewers" på GitHub. Se docs/flytning.md, afsnittet om miljøerne.',
    )
  }
  return true
}

if (import.meta.main) {
  await runProgram(async () => {
    const names = ['ENVIRONMENT', 'COMMIT', 'VERSION', 'GITHUB_REPOSITORY', 'GITHUB_TOKEN']
    const [environment, commit, version, repository, token] = readSettings(...names)
    const api = createApi({ repository, token })
    const isRollback = process.env.ROLLBACK === 'true'
    await verifyVersion({ api, root: projectRoot, environment, commit, version, isRollback })
    const ready = await isEnvironmentReady({ api, environment })
    setOutput('ready', String(ready))
    writeSummary(
      ready
        ? `${version} (${commit.slice(0, 7)}) ligger på main og må komme i ${environment}.`
        : `**Ikke slået til endnu:** Miljøet \`${environment}\` findes ikke på GitHub, så der udgives ikke. Kontrollerne kører alligevel. Se docs/opsaetning.md.`,
    )
  })
}
