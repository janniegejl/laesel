// The packages must be the ones their names say, from npm's own registry. On GitHub this runs before anything is
// installed, so it may only use what Node has itself.
import { existsSync, readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join, posix } from 'node:path'

const LOCK = 'package-lock.json'
// The deploy installs firebase-tools from here, beside the access to Google. The folder is protected, so the
// packages it brings along cannot change without a person, as they can in the root.
const DEPLOY = 'scripts/firebase-tools'
const DEPLOY_TOOL = 'firebase-tools'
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

/** What checks, builds and publishes the app is changed by a person, who writes the new version here first. */
const TOOLS = new Map(Object.entries(JSON.parse(readFileSync(new URL('../check-tools.json', import.meta.url), 'utf8'))))

function checkTools({ dependencies = {}, devDependencies = {} }, { packages = {} }, tools, isDeploy) {
  const wanted = isDeploy ? dependencies : devDependencies
  return [...tools]
    .filter(([name, version]) => [wanted[name], packages[`node_modules/${name}`]?.version].some((at) => at !== version))
    .map(
      ([name, version]) =>
        `${name} skal være version ${version} både her og i ${LOCK} ved siden af. Den er et værktøj til kontrollerne, og en ny version kræver, at Lars retter scripts/check-tools.json.`,
    )
}

function checkPackageFile({ dependencies, devDependencies, ...others }) {
  const unknown = Object.keys(others).filter((name) => !FIELDS.includes(name))
  const versions = Object.entries({ ...dependencies, ...devDependencies })
    .filter(([, version]) => !EXACT.test(version))
    .map(([name, version]) => `${name} skal have en bestemt version fra npm som 1.2.3 og ikke "${version}".`)
  const fields = unknown.map((name) => `Feltet ${name} kan ændre pakker eller værktøjer og må ikke bruges. Fjern det.`)
  return [...fields, ...versions]
}

export async function run({ root, tools = TOOLS }) {
  const at = (file, messages) => messages.map((message) => ({ file, message }))
  const checkFolder = async (folder, toolsHere) => {
    const [own, lockFile, otherLock] = ['package.json', LOCK, OTHER_LOCK].map((name) => posix.join(folder, name))
    const manifest = await readJson(root, own)
    const lock = await readJson(root, lockFile)
    return [
      ...at(otherLock, existsSync(join(root, otherLock)) ? [`Filen gælder i stedet for ${LOCK}. Slet den.`] : []),
      ...at(own, checkPackageFile(manifest)),
      ...at(own, checkTools(manifest, lock, toolsHere, folder === DEPLOY)),
      ...at(lockFile, checkLockFile(lock)),
    ]
  }
  const found = await checkFolder('', tools)
  if (!tools.has(DEPLOY_TOOL)) return found
  return [...found, ...(await checkFolder(DEPLOY, new Map([[DEPLOY_TOOL, tools.get(DEPLOY_TOOL)]])))]
}
