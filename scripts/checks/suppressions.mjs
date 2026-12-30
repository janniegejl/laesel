// Nothing in the code may switch a check off. Documents may mention the words.
import { isDocument, listFiles, searchFiles } from '../lib/files.mjs'

// Written in two parts, so this file does not find itself.
const words = [
  ['NO', 'SONAR'],
  ['@ts-', 'ignore'],
  ['@ts-', 'nocheck'],
  ['@ts-', 'expect-error'],
  ['@vue-', 'ignore'],
  ['@vue-', 'expect-error'],
  ['@vue-', 'skip'],
  ['@vue-', 'nocheck'],
  ['eslint-', 'disable'],
  ['v8 ', 'ignore'],
  ['c8 ', 'ignore'],
  ['istanbul ', 'ignore'],
  // Also its "disable", which Node itself understands.
  ['node:', 'coverage'],
  ['gitleaks:', 'allow'],
  ['zizmor:', ' ignore'],
].map((parts) => parts.join('').replace(' ', '\\s+'))

const patterns = [
  {
    pattern: new RegExp(words.join('|'), 'gi'),
    message: ([word]) => `"${word}" slår en kontrol fra. Fjern det, og ret det, kontrollen peger på.`,
  },
  {
    // A comment that changes rules for one file.
    pattern: /\/\*\s*eslint\s+[\w@/-]+\s*:/g,
    message: 'Kommentaren ændrer kontrollens regler i denne fil. Fjern den, og ret koden.',
  },
]

export async function run({ root }) {
  const files = (await listFiles(root)).filter((file) => !isDocument(file))
  return searchFiles(root, files, patterns)
}
