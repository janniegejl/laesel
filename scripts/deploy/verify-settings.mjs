// The environment's variables on GitHub. Without a project there is nothing to publish to yet.
// With one, the rest must be there too.
import { Stop, runProgram, setOutput, writeSummary } from '../lib/github.mjs'

const PATTERNS = {
  FIREBASE_PROJECT_ID: /^[a-z][a-z\d-]{4,28}[a-z\d]$/,
  FIREBASE_HOSTING_SITE: /^[a-z\d][a-z\d-]*[a-z\d]$/,
  GOOGLE_WORKLOAD_IDENTITY_PROVIDER:
    /^projects\/\d+\/locations\/global\/workloadIdentityPools\/[a-z\d-]+\/providers\/[a-z\d-]+$/,
  GOOGLE_SERVICE_ACCOUNT: /^[a-z\d-]+@[a-z\d-]+\.iam\.gserviceaccount\.com$/,
}

/** The address of the app, or undefined when Firebase is not set up yet. */
export function readAddress(settings) {
  if (!settings.FIREBASE_PROJECT_ID) return undefined
  const wrong = Object.entries(PATTERNS).filter(([name, pattern]) => !pattern.test(settings[name] ?? ''))
  if (wrong.length > 0) {
    const names = wrong.map(([name]) => name).join(' og ')
    throw new Stop(`Miljøets variabel ${names} mangler eller er skrevet forkert. Se docs/opsaetning.md.`)
  }
  return `https://${settings.FIREBASE_HOSTING_SITE}.web.app`
}

if (import.meta.main) {
  await runProgram(() => {
    const address = readAddress(process.env)
    setOutput('address', address ?? '')
    if (!address) {
      writeSummary(
        '**Ikke slået til endnu:** Miljøet har ingen `FIREBASE_PROJECT_ID`, så der udgives ikke. Se docs/opsaetning.md.',
      )
    }
  })
}
