// The packages must be the ones their names say, from npm's own registry. On GitHub this runs before anything is
// installed, so it may only use what Node has itself.
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

const LOCK = 'package-lock.json'
// npm would use this one instead and never look at the other.
const OTHER_LOCK = 'npm-shrinkwrap.json'
const REGISTRY = 'https://registry.npmjs.org'
// Other fields can give a package another content (overrides), or a tool its settings (prettier, postcss, eslint).
const FIELDS = 'name private type license engines scripts dependencies devDependencies'.split(' ')
const EXACT = /^\d+\.\d+\.\d+(?:-[\w.-]+)?$/

// A folder may hold a package with another name. Otherwise anything could stand in the place of a known package,
// so each pair is written here by a person.
const OTHER_NAMES = new Map([
  ['pglite-2', '@electric-sql/pglite'],
  ['string-width-cjs', 'string-width'],
  ['strip-ansi-cjs', 'strip-ansi'],
  ['wrap-ansi-cjs', 'wrap-ansi'],
])

const readJson = async (root, file) => JSON.parse(await readFile(join(root, file), 'utf8'))

/** node_modules/a/node_modules/@b/c is a place for the package @b/c. */
const folderName = (path) => path.split('node_modules/').at(-1)

const isRealHash = (integrity) => /^sha512-[A-Za-z\d+/]{86}==$/.test(integrity)

function problemOf(path, { name, version, resolved, integrity, link }) {
  if (!path.startsWith('node_modules/') || link) return 'er en mappe og ikke en pakke fra npm'
  const folder = folderName(path)
  if (name !== undefined && name !== folder && OTHER_NAMES.get(folder) !== name) return `er i virkeligheden ${name}`
  const real = name ?? folder
  const address = `${REGISTRY}/${real}/-/${real.split('/').at(-1)}-${version}.tgz`
  if (resolved !== address) return `hentes fra ${resolved ?? 'et ukendt sted'} og ikke fra ${address}`
  return isRealHash(integrity) ? undefined : 'har ingen kontrolsum (sha512)'
}

function checkLockFile({ lockfileVersion, packages }) {
  if (lockfileVersion !== 3 || !packages) return ['Filen har et format, kontrollen ikke kender.']
  return Object.entries(packages)
    .filter(([path]) => path !== '')
    .map(([path, entry]) => [path, problemOf(path, entry)])
    .filter(([, problem]) => problem)
    .map(([path, problem]) => `${path} ${problem}. Slet ændringen i filen, og hent pakken igen med npm install.`)
}

function checkPackageFile({ dependencies, devDependencies, ...others }) {
  const unknown = Object.keys(others).filter((name) => !FIELDS.includes(name))
  const versions = Object.entries({ ...dependencies, ...devDependencies })
    .filter(([, version]) => !EXACT.test(version))
    .map(([name, version]) => `${name} skal have en bestemt version fra npm som 1.2.3 og ikke "${version}".`)
  const fields = unknown.map((name) => `Feltet ${name} kan ændre pakker eller værktøjer og må ikke bruges. Fjern det.`)
  return [...fields, ...versions]
}

export async function run({ root }) {
  const at = (file, messages) => messages.map((message) => ({ file, message }))
  return [
    ...at(OTHER_LOCK, existsSync(join(root, OTHER_LOCK)) ? [`Filen gælder i stedet for ${LOCK}. Slet den.`] : []),
    ...at('package.json', checkPackageFile(await readJson(root, 'package.json'))),
    ...at(LOCK, checkLockFile(await readJson(root, LOCK))),
  ]
}
