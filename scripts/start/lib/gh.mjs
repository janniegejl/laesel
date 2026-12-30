// Asks GitHub through gh, with the login of the person who runs the setup.
import { spawnSync } from 'node:child_process'
import { Stop } from '../../lib/github.mjs'

const OTHER_LOGIN = new Set(['GH_REPO', 'GH_TOKEN', 'GITHUB_TOKEN'])

/** The settings of the shell without what would point gh at another repository or another login. */
export const withoutTokens = (settings) =>
  Object.fromEntries(Object.entries(settings).filter(([name]) => !OTHER_LOGIN.has(name)))

/** `env` decides which login is used: Jannie's own is kept in a folder of its own, away from Claude. */
export function createGitHub({ repository, env = process.env, run = spawnSync }) {
  const environment = { ...withoutTokens(env), GH_PROMPT_DISABLED: '1' }

  function gh(args, { input } = {}) {
    const answer = run('gh', args, { encoding: 'utf8', env: environment, input })
    if (answer.error) throw new Stop('GitHubs program "gh" kunne ikke startes. Er det installeret?')
    return answer
  }

  const github = {
    repository,
    gh,
    /**
     * `path` comes after the address of the repository, or stands alone when it begins with "/". 404 gives undefined,
     * and so does 409 when reading: the list of allowed actions has no answer until it is in use.
     */
    api(method, path, body) {
      const address = path.startsWith('/')
        ? path.slice(1)
        : ['repos', github.repository, path].filter(Boolean).join('/')
      const args = ['api', '--hostname', 'github.com', '-X', method, address, ...(body ? ['--input', '-'] : [])]
      const { status, stdout, stderr } = gh(args, { input: body && JSON.stringify(body) })
      if (status === 0) return stdout.trim() === '' ? true : JSON.parse(stdout)
      if (stderr.includes('(HTTP 404)')) return undefined
      if (method === 'GET' && stderr.includes('(HTTP 409)')) return undefined
      throw new Stop(`GitHub sagde nej til ${method} ${address}.\nTeknisk detalje: ${stderr.trim()}`)
    },
    owner: () => github.repository.split('/')[0],
    /** The text of a file as it is on main. */
    fileOnMain(path) {
      const file = github.api('GET', `contents/${path}?ref=main`)
      return file && Buffer.from(file.content, 'base64').toString('utf8')
    },
    page: (path = '') => `https://github.com/${github.repository}${path}`,
  }
  return github
}
