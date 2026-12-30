// Keeps the one draft of the next release pointing at the commit that is in QA. Its text is made from the
// titles of the pull requests, which are written in Danish for the owner of the app.
import { byCode, git } from '../lib/files.mjs'
import { Stop, createApi, readSettings, runProgram, writeSummary } from '../lib/github.mjs'
import { VERSION } from '../lib/releases.mjs'
import { projectRoot } from '../lib/tools.mjs'

/** A title is written by a person. It may not mention anybody or change how the text looks. */
const asPlainText = (title) =>
  title
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[\\`*_<>[\]|~#]/g, '\\$&')
    .replaceAll('@', '@\u200B')

export function describeRelease({ pulls, isFirst, commit }) {
  const packages = pulls.filter(({ user }) => user?.login === 'dependabot[bot]')
  const changes = pulls.filter((pull) => !packages.includes(pull))
  const lines = changes.map(({ number, title }) => `- ${asPlainText(title)} (#${number})`)
  if (packages.length > 0) {
    const numbers = packages.map(({ number }) => `#${number}`).join(', ')
    lines.push(`- Opdaterede pakker (${numbers})`)
  }
  if (isFirst) lines.unshift('- Den første udgave af Læsel')
  if (lines.length === 0) lines.push('- Små rettelser uden pull request')
  return `## Nyt i denne version\n\n${lines.join('\n')}\n\nDet samme som i QA: ${commit.slice(0, 7)}\n`
}

/** The pull requests that came to main after the newest release. */
export async function findPulls({ api, root, commit }) {
  const tags = (await git(root, 'tag', '--list', '--merged', commit)).split('\n').filter((tag) => VERSION.test(tag))
  const order = (tag) => VERSION.exec(tag).slice(1).map(Number)
  const newest = tags.toSorted((a, b) => order(a)[0] - order(b)[0] || order(a)[1] - order(b)[1]).at(-1)
  if (!newest) return { isFirst: true, pulls: [] }
  const list = await git(root, 'rev-list', '--first-parent', '--reverse', `refs/tags/${newest}..${commit}`)
  const found = new Map()
  for (const sha of list.split('\n').filter(Boolean)) {
    const pulls = (await api('GET', `/commits/${sha}/pulls`)) ?? []
    for (const pull of pulls) if (pull.merged_at && pull.base.ref === 'main') found.set(pull.number, pull)
  }
  return { isFirst: false, pulls: [...found.values()] }
}

/** Changes the draft that is there, or makes the first one. */
export async function updateDraft({ api, version, commit, body }) {
  if (await api('GET', `/git/ref/tags/${version}`)) {
    // GitHub would use the tag and ignore the commit.
    throw new Stop(`Der findes allerede et tag, der hedder ${version}. Kør workflowet igen.`)
  }
  const drafts = (await api.list('/releases')).filter(({ draft }) => draft)
  if (drafts.length > 1) {
    const names = drafts.map(({ name }) => name).toSorted(byCode)
    throw new Stop(`Der er flere release-kladder (${names.join(', ')}). Slet alle undtagen én under Releases.`)
  }
  const content = { tag_name: version, target_commitish: commit, name: version, body, draft: true, prerelease: false }
  const [draft] = drafts
  const saved = draft ? await api('PATCH', `/releases/${draft.id}`, content) : await api('POST', '/releases', content)
  if (!saved) throw new Stop('Release-kladden forsvandt undervejs. Kør jobbet igen.')
  return saved.html_url
}

if (import.meta.main) {
  await runProgram(async () => {
    const names = ['VERSION', 'COMMIT', 'GITHUB_REPOSITORY', 'GITHUB_TOKEN']
    const [version, commit, repository, token] = readSettings(...names)
    const api = createApi({ repository, token })
    const body = describeRelease({ ...(await findPulls({ api, root: projectRoot, commit })), commit })
    const address = await updateDraft({ api, version, commit, body })
    writeSummary(`Kladden til ${version} er klar: ${address}\n\n${body}`)
  })
}
