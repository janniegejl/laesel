// CodeQL's own job is green also when it has found something. This makes it red.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { Stop, readSettings, runProgram, writeSummary } from '../lib/github.mjs'

/** `folder` holds one report for each language, in the format SARIF. */
export function readFindings(folder) {
  const files = readdirSync(folder).filter((name) => name.endsWith('.sarif'))
  if (files.length === 0) throw new Stop('CodeQL har ikke afleveret noget svar.')
  const runs = files.flatMap((name) => JSON.parse(readFileSync(join(folder, name), 'utf8')).runs)
  return runs.flatMap(({ results }) => {
    if (!results) throw new Stop('CodeQL blev ikke færdig.')
    return results.map(({ ruleId, message, locations }) => {
      const place = locations?.[0]?.physicalLocation
      return `${place?.artifactLocation?.uri}:${place?.region?.startLine}: ${message.text} (${ruleId})`
    })
  })
}

if (import.meta.main) {
  await runProgram(() => {
    const [folder] = readSettings('CODEQL_RESULTS')
    const findings = readFindings(folder)
    if (findings.length === 0) return
    const list = `\n\n- ${findings.join('\n- ')}`
    // It was green when it was released. What is found now comes from newer rules.
    if (process.env.ROLLBACK === 'true') writeSummary(`CodeQL fandt noget, der ikke stopper en tilbagerulning:${list}`)
    else throw new Stop(`CodeQL fandt noget, der skal rettes:${list}`)
  })
}
