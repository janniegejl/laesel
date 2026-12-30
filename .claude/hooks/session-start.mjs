// When a conversation begins: tells Claude where the work stands. It only reads what is on this machine, so
// it is quick and works without a network, before there is a remote and before the first release.
import { existsSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { git } from '../../scripts/lib/files.mjs'
import { isInstalled, projectRoot, toolNames } from '../../scripts/lib/tools.mjs'
import { runHook } from './lib/input.mjs'

const MAX_FILES = 4
const MAX_TITLES = 3
const OLD_AFTER_DAYS = 7

/** The answer from Git, or an empty text when there is none, such as before the first release. */
const ask = (...args) =>
  git(projectRoot, ...args).then(
    (output) => output.trimEnd(),
    () => '',
  )

const lines = (text) => text.split('\n').filter(Boolean)
const shown = (items, most) => [...items.slice(0, most), ...(items.length > most ? ['...'] : [])]

async function describeBranch() {
  const [branch, status] = await Promise.all([
    ask('symbolic-ref', '--short', '-q', 'HEAD'),
    ask('status', '--porcelain'),
  ])
  const files = lines(status).map((line) => line.slice(3))
  const place = branch ? `Branch: ${branch}` : 'Branch: none (a single version is checked out)'
  const note = branch === 'main' ? ' (new work starts on its own branch)' : ''
  if (files.length === 0) return [`${place}${note}`, 'Unsaved files: none']
  return [`${place}${note}`, `Unsaved files: ${files.length} (${shown(files, MAX_FILES).join(', ')})`]
}

async function describeRelease() {
  const main = (await ask('rev-parse', '-q', '--verify', 'origin/main')) ? 'origin/main' : 'main'
  const tag = await ask('describe', '--tags', '--abbrev=0', '--match', 'v[0-9]*', main)
  const titles = lines(await ask('log', '--first-parent', '--format=%s', tag ? `${tag}..${main}` : main))
  if (titles.length === 0) return [tag ? `Waiting for production: nothing (latest release: ${tag})` : 'main is empty']
  const since = tag ? `since ${tag}` : 'nothing has been released yet'
  return [
    `Waiting for production: ${titles.length} on main (${since})`,
    ...shown(titles, MAX_TITLES).map((title) => `  - ${title.slice(0, 100)}`),
  ]
}

/** What is missing or old, in Danish and with what Claude does about it, as the user may have to say yes. */
async function describeProblems() {
  const problems = []
  const hooks = await ask('config', '--get', 'core.hooksPath')
  const isReady = hooks === '.githooks' && toolNames.every((name) => isInstalled(name))
  if (!existsSync(join(projectRoot, 'node_modules'))) {
    problems.push('Læsels pakker mangler på denne Mac. Claude henter dem med npm ci og kører derefter npm run setup.')
  } else if (!isReady) {
    problems.push(
      'Opsætningen på denne Mac er ikke færdig. Claude kører npm run setup og spørger dig, før noget bliver hentet.',
    )
  }
  const fetched = join(projectRoot, await ask('rev-parse', '--git-path', 'FETCH_HEAD'))
  const days = existsSync(fetched) ? Math.floor((Date.now() - statSync(fetched).mtimeMs) / 86_400_000) : 0
  if (days > OLD_AFTER_DAYS && (await ask('remote'))) {
    problems.push(`Det er ${days} dage siden, der blev hentet nyt fra GitHub. Claude henter det med git fetch.`)
  }
  return problems
}

await runHook('session-start', async () => {
  const parts = await Promise.all([describeBranch(), describeRelease(), describeProblems()])
  const additionalContext = ['Where the work in Læsel stands:', ...parts.flat()].join('\n')
  return { hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext } }
})
