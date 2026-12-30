// Versions are named v2026.1, v2026.2 and so on. A release is a version on GitHub that has been published.
import { git } from './files.mjs'
import { Stop } from './github.mjs'

export const VERSION = /^v(\d{4})\.([1-9]\d*)$/

export function requireVersion(version) {
  if (!VERSION.test(version)) throw new Stop(`"${version}" er ikke et versionsnavn. Det skal ligne v2026.1.`)
}

/** The commit of a published release and when it came. Drafts and trial versions do not count. */
export async function findRelease({ api, root, version }) {
  requireVersion(version)
  // GitHub only finds published releases by their tag.
  const release = await api('GET', `/releases/tags/${version}`)
  if (!release || release.draft || release.prerelease) {
    throw new Stop(`${version} er ikke en udgivet release. Se listen under Releases på GitHub.`)
  }
  const commit = (await git(root, 'rev-parse', '--verify', `refs/tags/${version}^{commit}`)).trim()
  // NaN when GitHub gives no date, and nothing is older or newer than that.
  return { commit, publishedAt: Date.parse(release.published_at) }
}
