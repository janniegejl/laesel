// The name that the next release gets. QA shows it already, since that is what will be released.
import { git } from '../lib/files.mjs'
import { readSettings, runProgram, setOutput } from '../lib/github.mjs'
import { VERSION } from '../lib/releases.mjs'
import { projectRoot } from '../lib/tools.mjs'

/** `tags` are all tags in the repository. A tag stays when its release is deleted, so no name is used twice. */
export function nextVersion(tags, year) {
  const numbers = tags
    .map((tag) => VERSION.exec(tag))
    .filter((found) => Number(found?.[1]) === year)
    .map(([, , number]) => Number(number))
  return `v${year}.${Math.max(0, ...numbers) + 1}`
}

if (import.meta.main) {
  await runProgram(async () => {
    readSettings('GITHUB_OUTPUT')
    const tags = (await git(projectRoot, 'tag', '--list')).split('\n')
    const year = Number(new Date().toLocaleDateString('en', { year: 'numeric', timeZone: 'Europe/Copenhagen' }))
    const version = nextVersion(tags, year)
    setOutput('version', version)
    console.log(`Næste version: ${version}`)
  })
}
