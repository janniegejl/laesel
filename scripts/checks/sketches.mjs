// Sketches are free of every other rule, so they may not come into main.
import { listFiles } from '../lib/files.mjs'
import { SKETCHES } from '../lib/dev-pages.mjs'

export async function run({ root }) {
  const found = (await listFiles(root)).filter((file) => file.startsWith(SKETCHES))
  if (found.length === 0) return []
  const message = `Der er stadig skitser (${found.length}). Byg den valgte rigtigt i src/components/, og slet resten af ${SKETCHES}, før arbejdet skal i main.`
  return [{ file: found[0], message }]
}
