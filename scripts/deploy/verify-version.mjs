// The first thing in every deploy, before anything can ask Google for access: may this commit go there?
// deploy.yml runs it from main and never from the commit it looks at, which could have changed it.
import { projectRoot } from '../lib/tools.mjs'
import { runCommand } from '../lib/run-command.mjs'
import { Stop, createApi, readSettings, runProgram, setOutput, writeSummary } from '../lib/github.mjs'
import { findReleaseCommit, requireVersion } from '../lib/releases.mjs'

const ENVIRONMENTS = ['qa', 'production']

/** Throws when the commit may not be published there. */
export async function verifyVersion({ api, root, environment, commit, version }) {
  if (!ENVIRONMENTS.includes(environment)) throw new Stop(`Miljøet skal være ${ENVIRONMENTS.join(' eller ')}.`)
  if (!/^[\da-f]{40}$/.test(commit)) throw new Stop('commit skal være det fulde nummer på 40 tegn.')
  requireVersion(version)
  const { code } = await runCommand('git', ['merge-base', '--is-ancestor', commit, 'refs/remotes/origin/main'], {
    cwd: root,
  })
  // 1 is no. Other codes mean that the commit does not exist here.
  if (code !== 0) throw new Stop(`${commit.slice(0, 7)} ligger ikke på main og bliver ikke udgivet.`)
  if (environment === 'production' && (await findReleaseCommit({ api, root, version })) !== commit) {
    throw new Stop(`Releasen ${version} peger på et andet commit end ${commit.slice(0, 7)}.`)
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
    await verifyVersion({ api, root: projectRoot, environment, commit, version })
    const ready = await isEnvironmentReady({ api, environment })
    setOutput('ready', String(ready))
    writeSummary(
      ready
        ? `${version} (${commit.slice(0, 7)}) ligger på main og må komme i ${environment}.`
        : `**Ikke slået til endnu:** Miljøet \`${environment}\` findes ikke på GitHub, så der udgives ikke. Kontrollerne kører alligevel. Se docs/opsaetning.md.`,
    )
  })
}
