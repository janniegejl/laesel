import { onBeforeUnmount, onMounted } from 'vue'

/** Lets the browser ask before the tab is closed or the page is loaded again. The browser has its own words for it. */
export function useCloseWarning(isNeeded: () => boolean): void {
  const warn = (event: BeforeUnloadEvent) => {
    if (isNeeded()) event.preventDefault()
  }
  onMounted(() => window.addEventListener('beforeunload', warn))
  onBeforeUnmount(() => window.removeEventListener('beforeunload', warn))
}
