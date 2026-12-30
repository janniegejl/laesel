// What only exists while `npm run dev` runs: the page with sketches and the practice login that signs in by itself.
// Both start in src/dev/start.ts, which stands in no file that is built. Vite puts it into the page here, so there is no
// mode and no variable that could bring it along by mistake.
import { readdir, stat } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'
import { byCode } from './files.mjs'

export const SKETCHES = 'src/sketches/'
const DEV = 'src/dev/'
const APP = '/src/main.ts'
/** The address with the list of sketches, and the message when one is saved. src/dev/sketchList.ts has the same names. */
const LIST = '/__sketches'
const CHANGED = 'laesel:sketch'

const localName = (root, path) => relative(root, path).split(sep).join('/')

/** subject/name of a sketch, or undefined for another file. What lies deeper belongs to a sketch and is not one. */
function idOf(root, path) {
  const file = localName(root, path)
  return new RegExp(`^${SKETCHES}([^/]+/[^/]+)\\.vue$`).exec(file)?.[1]
}

async function listSketches(root) {
  const entries = await readdir(join(root, SKETCHES), { recursive: true, withFileTypes: true }).catch(() => [])
  const paths = entries.filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath, entry.name))
  const found = await Promise.all(
    paths
      .filter((path) => idOf(root, path))
      // It can be deleted at the same moment.
      .map(async (path) => ({
        id: idOf(root, path),
        savedAt: (await stat(path).catch(() => undefined))?.mtimeMs ?? 0,
      })),
  )
  return found.toSorted((a, b) => byCode(a.id, b.id))
}

/** In the middle of a change a file can be broken. Then the page is not told, and keeps the last version that worked. */
async function isBroken({ moduleGraph, transformRequest, logger }, modules) {
  for (const module of modules) {
    moduleGraph.invalidateModule(module)
    try {
      await transformRequest(module.url)
    } catch (error) {
      logger.error(`${error.message}\n${error.frame ?? ''}`, { timestamp: true })
      return true
    }
  }
  return false
}

export function devPages() {
  return {
    name: 'laesel-dev-pages',
    apply: (_config, { command, mode, isPreview }) => command === 'serve' && mode === 'development' && !isPreview,
    // Vite's own box with an English error would lie over the page. The error is in the output of `npm run dev`.
    config: () => ({ server: { hmr: { overlay: false } } }),
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        if (!html.includes(`src="${APP}"`)) throw new Error(`index.html does not start ${APP}. Mend dev-pages.mjs.`)
        return html.replace(`src="${APP}"`, `src="/${DEV}start.ts"`)
      },
    },
    configureServer({ config: { root }, middlewares, watcher, ws }) {
      middlewares.use(LIST, (_request, response) => {
        void listSketches(root).then((sketches) => {
          response.setHeader('Content-Type', 'application/json')
          response.end(JSON.stringify(sketches))
        })
      })
      watcher.on('all', (_event, path) => {
        if (localName(root, path).startsWith(SKETCHES)) {
          ws.send({ type: 'custom', event: CHANGED, data: { id: idOf(root, path) } })
        }
      })
    },
    // A component keeps its last version by itself. Another file can make the whole page load again.
    async hotUpdate({ file, modules }) {
      const { environment } = this
      if (environment.name !== 'client' || !file.endsWith('.ts')) return undefined
      const { moduleGraph, logger } = environment
      const transformRequest = (url) => environment.transformRequest(url)
      return (await isBroken({ moduleGraph, transformRequest, logger }, modules)) ? [] : undefined
    },
  }
}

/** Stops every build, also for QA and the tests, that would take a sketch or something from src/dev/ with it. */
export function neverInABuild() {
  let root = ''
  return {
    name: 'laesel-never-in-a-build',
    apply: 'build',
    enforce: 'pre',
    configResolved(config) {
      root = config.root
    },
    load(id) {
      const file = localName(root, id.split('?')[0])
      if (![SKETCHES, DEV].some((folder) => file.startsWith(folder))) return
      this.error(`${file} er kun til "npm run dev" og må ikke hentes af appen. Byg den rigtigt i src/components/.`)
    },
  }
}
