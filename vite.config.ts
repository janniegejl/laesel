import vue from '@vitejs/plugin-vue'
import { defineConfig, type Plugin } from 'vite'
import { toEnvironment } from './src/data/environmentNames'

/** Writes dist/version.json, so a deploy can be checked against the commit it was built from. */
function versionFile(): Plugin {
  let content = ''
  return {
    name: 'laesel-version-file',
    apply: 'build',
    configResolved({ env, mode }) {
      content = JSON.stringify({
        version: (env.VITE_APP_VERSION as string | undefined) || 'dev',
        commit: (env.VITE_COMMIT as string | undefined) || 'unknown',
        // Throws on an unknown mode, so the build fails here and not when the app starts.
        environment: toEnvironment(mode),
      })
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'version.json', source: content })
    },
  }
}

export default defineConfig({
  plugins: [vue(), versionFile()],
  server: { port: 5173 },
  // The first versions with light-dark(). Older targets make the build rewrite the theme colours.
  build: { cssTarget: ['chrome123', 'edge123', 'firefox120', 'safari17.5'] },
})
