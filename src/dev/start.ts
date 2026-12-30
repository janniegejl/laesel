// The first file with `npm run dev`, instead of src/main.ts. scripts/lib/dev-pages.mjs puts it there.
import { sketches as texts } from '../texts/sketches'

/** Claude is in the middle of a change, and the page was loaded just then. */
function waitForChange() {
  document.querySelector('#app')?.replaceChildren(texts.appUnfinished)
  for (const event of ['vite:beforeUpdate', 'vite:beforeFullReload'] as const) {
    import.meta.hot?.on(event, () => {
      location.reload()
    })
  }
}

try {
  if (location.pathname === '/sketches') await import('./showSketches')
  else {
    await import('./practice')
    await import('../main')
  }
} catch (error) {
  console.error(error)
  waitForChange()
}
