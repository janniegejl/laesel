// The one check that main requires. In a deploy it runs from main, as checks.yml does, so the two have the same jobs.
// It is green only when every job was green, or did not run for a reason
// that is known here. GitHub counts a skipped job as good, so that cannot be left to GitHub.
import { Stop, readSettings, runProgram, writeSummary } from '../lib/github.mjs'

const OFF = 'Ikke slået til endnu'
const NOT_HERE = 'Bruges ikke ved denne slags kørsel'

/** Every job in checks.yml, and why it may be skipped. A job that is missing here or there is an error. */
export const JOBS = {
  rules: () => undefined,
  app: () => undefined,
  'check-program': () => undefined,
  codeql: ({ isPrivate }) => isPrivate && `${OFF}: kræver, at repoet er offentligt`,
  dependencies: ({ isPrivate, event }) =>
    (isPrivate && `${OFF}: kræver, at repoet er offentligt`) || (event !== 'pull_request' && NOT_HERE),
  sonarqube: ({ sonarKey, event }) =>
    (!sonarKey && `${OFF}: variablen SONAR_PROJECT_KEY mangler`) ||
    // An older version would be saved as the newest one in SonarQube.
    (!['pull_request', 'push'].includes(event) && NOT_HERE),
}

/** `needs` is what GitHub knows about the jobs. */
export function judge(needs, situation) {
  const names = new Set([...Object.keys(JOBS), ...Object.keys(needs)])
  return [...names].map((name) => {
    const result = needs[name]?.result
    if (result === 'success') return { name, ok: true, text: 'Grøn' }
    const reason = result === 'skipped' && JOBS[name]?.(situation)
    if (reason) return { name, ok: true, text: reason }
    const problems = { failure: 'Rød', cancelled: 'Afbrudt', skipped: 'Sprunget over uden grund' }
    return { name, ok: false, text: problems[result] ?? 'Jobbet mangler' }
  })
}

if (import.meta.main) {
  await runProgram(() => {
    const [needs, isPrivate, event] = readSettings('NEEDS', 'IS_PRIVATE', 'GITHUB_EVENT_NAME')
    const situation = { isPrivate: isPrivate === 'true', event, sonarKey: process.env.SONAR_PROJECT_KEY }
    const verdict = judge(JSON.parse(needs), situation)
    const rows = verdict.map(({ name, ok, text }) => `| ${name} | ${ok ? '' : '❌ '}${text} |`)
    writeSummary(['| Kontrol | Resultat |', '|---|---|', ...rows].join('\n'))
    if (verdict.some(({ ok }) => !ok)) throw new Stop('Ikke alle kontroller er grønne.')
  })
}
