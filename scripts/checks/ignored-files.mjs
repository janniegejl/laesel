// The other checks look at the files Git knows. A line in .gitignore, or in the user's own Git
// settings, could therefore hide code from all of them.
import { listIgnoredFiles } from '../lib/files.mjs'

export async function run({ root }) {
  return (await listIgnoredFiles(root)).map((file) => ({
    file,
    message:
      'Git ser bort fra filen, så kontrollerne ser den ikke. Fjern den linje i .gitignore, der skjuler den, eller slet filen.',
  }))
}
