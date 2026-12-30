// Changes in the project that the setup itself needs. They are made on GitHub as a pull request, so nothing on
// the Mac is touched, and the checks on GitHub decide as always.
import { Stop } from '../../lib/github.mjs'

const SIGNATURE = '🤖 Lavet af `scripts/start/setup-lars.mjs`'

async function findPullRequest(github, branch) {
  const found = await github.api('GET', `pulls?state=open&head=${github.owner()}:${branch}`)
  return found?.[0]
}

/** One commit on a new branch from main. `files`: { path: text }. */
async function makeCommit(github, { branch, message, files }) {
  const main = await github.api('GET', 'git/ref/heads/main')
  const { tree } = await github.api('GET', `git/commits/${main.object.sha}`)
  const entries = Object.entries(files).map(([path, content]) => ({ path, mode: '100644', type: 'blob', content }))
  const newTree = await github.api('POST', 'git/trees', { base_tree: tree.sha, tree: entries })
  const commit = await github.api('POST', 'git/commits', { message, tree: newTree.sha, parents: [main.object.sha] })
  await github.api('POST', 'git/refs', { ref: `refs/heads/${branch}`, sha: commit.sha })
}

/** Makes the pull request, or finds the one that is open, and waits until it is on main. */
export async function changeThroughPullRequest({ github, terminal }, change) {
  let pull = await findPullRequest(github, change.branch)
  if (!pull) {
    if (await github.api('GET', `git/ref/heads/${change.branch}`)) {
      throw new Stop(
        `Branchen ${change.branch} findes fra sidst. Slet den på ${github.page('/branches')}, og kør igen.`,
      )
    }
    await makeCommit(github, { ...change, files: await change.makeFiles() })
    const body = `${change.body}\n\n${SIGNATURE}`
    pull = await github.api('POST', 'pulls', { title: change.title, head: change.branch, base: 'main', body })
  }
  terminal.open(pull.html_url)
  await terminal.pause(`${pull.html_url}\n${change.waitFor}`)
}

const CALLERS = ['qa', 'production', 'rollback'].map((name) => `.github/workflows/${name}.yml`)
const OWNERS = '.github/CODEOWNERS'
const WITH_ADDRESS = [...CALLERS, '.github/zizmor.yml']

/** The account that the workflows name as the owner. */
export async function ownerInWorkflows(github) {
  const text = (await github.fileOnMain(CALLERS[0])) ?? ''
  const owner = /\b([\w-]+)\/laesel\/\.github\/workflows\/deploy\.yml/.exec(text)?.[1]
  if (!owner) throw new Stop(`Kan ikke se, hvem der ejer appen i ${CALLERS[0]}.`)
  return owner
}

/** The files with a new owner. The one before stays beside the new one in CODEOWNERS. */
export async function filesWithOwner(github, old, owner) {
  const files = {}
  for (const path of [...WITH_ADDRESS, OWNERS]) {
    const text = await github.fileOnMain(path)
    if (!text) throw new Stop(`Filen ${path} findes ikke på main.`)
    files[path] =
      path === OWNERS
        ? text.replaceAll(/^\/.*@[\w-]+$/gm, (line) =>
            line.split(' ').includes(`@${owner}`) ? line : `${line} @${owner}`,
          )
        : text.replaceAll(`${old}/laesel/`, `${owner}/laesel/`)
  }
  return files
}
