// The environment's variables on GitHub. Without a project there is nothing to publish to yet.
// With one, the rest must be there too.
import { addressOf } from '../../src/data/firebaseConfig.ts'
import { Stop, readSettings, runProgram, setOutput, writeSummary } from '../lib/github.mjs'

const PATTERNS = {
  FIREBASE_PROJECT_ID: /^[a-z][a-z\d-]{4,28}[a-z\d]$/,
  FIREBASE_HOSTING_SITE: /^[a-z\d][a-z\d-]*[a-z\d]$/,
  GOOGLE_WORKLOAD_IDENTITY_PROVIDER:
    /^projects\/\d+\/locations\/global\/workloadIdentityPools\/[a-z\d-]+\/providers\/[a-z\d-]+$/,
  GOOGLE_SERVICE_ACCOUNT: /^[a-z\d-]+@[a-z\d-]+\.iam\.gserviceaccount\.com$/,
}

/**
 * The address of the app, or undefined when Firebase is not set up yet. `written` is the one in the project, which
 * Claude reads: it must be the same.
 */
export function readAddress(settings, written) {
  if (!settings.FIREBASE_PROJECT_ID) return undefined
  const wrong = Object.entries(PATTERNS).filter(([name, pattern]) => !pattern.test(settings[name] ?? ''))
  if (wrong.length > 0) {
    const names = wrong.map(([name]) => name).join(' og ')
    throw new Stop(`Miljøets variabel ${names} mangler eller er skrevet forkert. Se docs/opsaetning.md.`)
  }
  const address = `https://${settings.FIREBASE_HOSTING_SITE}.web.app`
  if (written !== address) {
    throw new Stop(
      `Appen udgives på ${address}, men i src/data/firebaseConfig.ts står ${written ?? 'ingen adresse'}. Ret addressOf i den fil, eller ret FIREBASE_HOSTING_SITE i miljøet på GitHub.`,
    )
  }
  return address
}

if (import.meta.main) {
  await runProgram(() => {
    const [environment] = readSettings('ENVIRONMENT')
    const address = readAddress(process.env, addressOf[environment])
    setOutput('address', address ?? '')
    if (!address) {
      writeSummary(
        '**Ikke slået til endnu:** Miljøet har ingen `FIREBASE_PROJECT_ID`, så der udgives ikke. Se docs/opsaetning.md.',
      )
    }
  })
}
