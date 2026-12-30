// Nothing from development or tests may end up in the app that real users get.
import { readdir, readFile } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'

export const FORBIDDEN = {
  'demo-laesel': 'testprojektet til emulatorerne',
  'laesel-emulator-enabled': 'forbindelsen til emulatorerne',
  ComponentGallery: 'siden med alle komponenter',
  // The name of its route in src/router.ts, and its title in src/texts/gallery.ts. A test in
  // tests/components/ComponentGallery.test.ts and tests/texts/gallery.test.ts keep them the same as here.
  'component-gallery': 'ruten til siden med alle komponenter',
  Komponentsiden: 'teksterne på siden med alle komponenter',
  // Its title in src/texts/sketches.ts, and the password in scripts/seed.mjs. tests/scripts/dev-pages.test.ts finds both
  // in what the dev server sends.
  Skitsebordet: 'siden med skitser',
  'practice-only': 'øvelogin',
}

// The build only leaves code out when it can see for itself that the condition is false.
const ADVICE =
  "Pak koden ind i en direkte sammenligning: if (import.meta.env.MODE !== 'production') { ... }. " +
  'Med environment fra src/data/environment.ts bliver koden liggende.'

const FOLDER = 'dist'
const VERSION_FILE = `${FOLDER}/version.json`

async function checkVersion(root) {
  const fail = (message) => [{ file: VERSION_FILE, message }]
  let version
  try {
    version = JSON.parse(await readFile(join(root, VERSION_FILE), 'utf8'))
  } catch {
    return fail('Filen mangler eller kan ikke læses. Den skal laves af vite.config.ts, når appen bygges.')
  }
  const missing = ['version', 'commit', 'environment'].filter(
    (name) => typeof version?.[name] !== 'string' || !version[name],
  )
  if (missing.length > 0) return fail(`Feltet ${missing.join(' og ')} mangler. Ret versionFile i vite.config.ts.`)
  if (version.environment !== 'production') {
    return fail(`Appen er bygget til "${version.environment}" og ikke til "production". Byg den med: npm run build`)
  }
  return []
}

export async function run({ root }) {
  const entries = await readdir(join(root, FOLDER), { recursive: true, withFileTypes: true }).catch(() => [])
  const files = entries.filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath, entry.name))
  if (!files.includes(join(root, FOLDER, 'index.html'))) {
    return [{ file: `${FOLDER}/index.html`, message: 'Der er ingen bygget app at kontrollere. Kør: npm run build' }]
  }
  const perFile = await Promise.all(
    files.map(async (path) => {
      const file = relative(root, path).split(sep).join('/')
      const content = `${file}\n${await readFile(path, 'utf8')}`
      return Object.entries(FORBIDDEN)
        .filter(([word]) => content.includes(word))
        .map(([word, what]) => ({
          file,
          message: `Indeholder "${word}": ${what} må ikke komme med til brugerne. ${ADVICE}`,
        }))
    }),
  )
  return [...perFile.flat(), ...(await checkVersion(root))]
}
