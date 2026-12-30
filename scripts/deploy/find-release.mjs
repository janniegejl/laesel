// Finds the commit of the release that somebody wants to go back to. Used by rollback.yml.
import { createApi, readSettings, runProgram, setOutput, writeSummary } from '../lib/github.mjs'
import { findReleaseCommit } from '../lib/releases.mjs'
import { projectRoot } from '../lib/tools.mjs'

await runProgram(async () => {
  const [version, repository, token] = readSettings('VERSION', 'GITHUB_REPOSITORY', 'GITHUB_TOKEN')
  const commit = await findReleaseCommit({ api: createApi({ repository, token }), root: projectRoot, version })
  setOutput('commit', commit)
  writeSummary(`Ruller tilbage til ${version} (${commit.slice(0, 7)}). Data og adgangsregler røres ikke.`)
})
