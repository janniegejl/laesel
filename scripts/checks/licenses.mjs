// Every installed package must have a licence on the list, and its own licence file must not
// say something stricter than its package information does.
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'

const ALLOWED = [
  'MIT',
  'ISC',
  'Apache-2.0',
  'BSD-2-Clause',
  'BSD-3-Clause',
  '0BSD',
  'BlueOak-1.0.0',
  'CC0-1.0',
  'CC-BY-4.0',
  'Python-2.0',
  'MPL-2.0',
  'OFL-1.1',
]

// Packages whose licence information is written in an old or unclear way. Each entry only counts
// for exactly this version with exactly this text, so an update has to be looked at again.
const LOOKED_UP = [
  // LICENSE is the Sonar Source-Available License v1.0; use approved by the project owner 2026-12-29
  { name: 'eslint-plugin-sonarjs', version: '4.2.3', written: 'LGPL-3.0-only', mayRestrict: true },
  // Comes with eslint-plugin-sonarjs and has no licence file. Approved together with it.
  { name: '@sonarsource/analyzer-commons-configurations', version: '2.31.0-5284', written: 'LGPL-3.0-only' },
  // LICENSE: "This software is released to the public domain." Approved as an exception.
  { name: 'deep-freeze', version: '0.0.1', written: 'public domain' },
  // LICENSE-MIT holds the MIT text. package.json only has the old "licenses" list, which says MIT.
  { name: 'fuzzy', version: '0.1.3', written: undefined },
  // LICENSE holds the BSD text with three clauses, the third being the one about endorsement.
  { name: 'url-template', version: '2.0.8', written: 'BSD' },
]

// Names of licences that limit what the code may be used for. `known` is how package.json would
// mention the same licence; then the package is judged on that instead.
const RESTRICTED = [
  { sign: /source[- ]available/i, known: /source[- ]available/i },
  { sign: /business source license/i, known: /BUSL|BSL-1\.1/ },
  { sign: /server side public license/i, known: /SSPL/ },
  { sign: /elastic license/i, known: /Elastic/ },
  { sign: /commons clause/i, known: /commons[- ]clause/i },
  { sign: /non-?competiti(?:ve|on)/i, known: /non-?competiti/i },
  { sign: /non-?commercial/i, known: /-NC|non-?commercial/i },
  { sign: /polyform/i, known: /PolyForm/ },
  { sign: /functional source license|fair source license/i, known: /FSL|Fair/ },
]
// The MPL and others mention the GNU licences further down, so these only count as the title.
const RESTRICTED_TITLES = [
  { sign: /gnu affero general public license/i, known: /AGPL/ },
  { sign: /gnu (?:lesser |library )?general public license/i, known: /GPL/ },
]
const TITLE_LENGTH = 400

const LICENSE_FILE = /^(?:licen[cs]e|copying|unlicense)(?:$|[.-])/i
// From a headline like "Third-party notices" the text is about other people's code.
const OTHERS_WORDS = /\b(?:third[- ]party|bundled|vendored)\b/i
const HEADLINE_LENGTH = 60

/** Reads "MIT", "(MIT OR GPL-3.0)" and the like. With OR one side is enough, with AND both must be fine. */
function isAllowed(expression) {
  const tokens = expression.match(/[()]|[^\s()]+/g) ?? []
  let position = 0
  const single = () => {
    const token = tokens[position++]
    if (token !== '(') return ALLOWED.includes(token)
    const inner = either()
    return tokens[position++] === ')' && inner
  }
  const sequence = (word, next, combine) => () => {
    let result = next()
    while (tokens[position] === word) {
      position++
      result = combine(next(), result)
    }
    return result
  }
  const both = sequence('AND', single, (a, b) => a && b)
  const either = sequence('OR', both, (a, b) => a || b)
  const result = either()
  // Anything left over, such as "MIT with changes", was not understood and is not allowed.
  return result && position === tokens.length
}

async function readJson(path) {
  return JSON.parse(await readFile(path, 'utf8'))
}

async function licenseTexts(folder) {
  const entries = await readdir(folder, { withFileTypes: true }).catch(() => [])
  const names = entries.filter((entry) => entry.isFile() && LICENSE_FILE.test(entry.name)).map((entry) => entry.name)
  return Promise.all(names.map(async (name) => ({ name, text: await readFile(join(folder, name), 'utf8') })))
}

/** The part of the file that is about the package itself. */
function ownText(text) {
  const lines = text.split('\n')
  const others = lines.findIndex((line) => line.length <= HEADLINE_LENGTH && OTHERS_WORDS.test(line))
  // At the very top it is not a headline for others, so the whole text counts.
  return others > 0 ? lines.slice(0, others).join('\n') : text
}

function hiddenRestriction(text, license) {
  const own = ownText(text)
  const title = own.slice(0, TITLE_LENGTH).replace(/\s+/g, ' ')
  const body = own.replace(/\s+/g, ' ')
  const found =
    RESTRICTED.find(({ sign, known }) => sign.test(body) && !known.test(license)) ??
    RESTRICTED_TITLES.find(({ sign, known }) => sign.test(title) && !known.test(license))
  return found && found.sign.exec(body)[0]
}

async function checkPackage(root, path, entry) {
  const name = entry.name ?? path.slice(path.lastIndexOf('node_modules/') + 'node_modules/'.length)
  const label = `${name} ${entry.version}`
  const lookedUp = LOOKED_UP.find(
    (known) => known.name === name && known.version === entry.version && known.written === entry.license,
  )
  const { license } = entry
  const findings = []
  if (lookedUp) {
    // Approved above. Unless the entry says mayRestrict, the licence file is still compared.
  } else if (typeof license !== 'string') {
    findings.push(`${label} oplyser ingen licens. Vælg en anden pakke.`)
  } else if (!isAllowed(license)) {
    findings.push(`${label} har licensen "${license}", som ikke er på listen over tilladte. Vælg en anden pakke.`)
  }
  for (const { name: file, text } of await licenseTexts(join(root, path))) {
    const restriction = hiddenRestriction(text, String(license))
    if (restriction && !lookedUp?.mayRestrict) {
      findings.push(
        `${label} oplyser licensen "${license}", men filen ${path}/${file} siger "${restriction}". Vælg en anden pakke.`,
      )
    }
  }
  return findings.map((message) => ({ file: 'package-lock.json', message }))
}

export async function run({ root }) {
  const { packages } = await readJson(join(root, 'package-lock.json'))
  const installed = await readdir(join(root, 'node_modules')).catch(() => [])
  if (installed.length === 0) {
    return [
      {
        file: 'node_modules',
        message: 'Pakkerne er ikke installeret, så licenserne kan ikke kontrolleres. Kør: npm ci',
      },
    ]
  }
  // The entry without a path is the project itself.
  const entries = Object.entries(packages).filter(([path, entry]) => path !== '' && !entry.link)
  if (entries.length === 0) throw new Error('package-lock.json indeholder ingen pakker.')
  return (await Promise.all(entries.map(([path, entry]) => checkPackage(root, path, entry)))).flat()
}
