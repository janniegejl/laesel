import { onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

/** In the address while the form is open. It holds nothing, so an address that is shared or saved opens nothing. */
const MARK = 'form'

/**
 * Makes the browser's back button close the form instead of leaving the page. On a phone that is a movement of the
 * finger, and it must not take what she has written with it.
 */
export function useBackCloses(isOpen: () => boolean, close: () => void): void {
  const route = useRoute()
  const router = useRouter()
  const isMarked = () => route.query[MARK] !== undefined

  async function mark() {
    if (!isMarked()) await router.push({ query: { ...route.query, [MARK]: 'open' } })
  }
  /** After the page was loaded again, or with the browser's forward button, there is a mark and no form. */
  async function removeMark() {
    if (isMarked()) await router.replace({ query: { ...route.query, [MARK]: undefined } })
  }

  onMounted(() => (isOpen() ? mark() : removeMark()))
  watch(isOpen, (isNowOpen) => {
    if (isNowOpen) void mark()
    else if (isMarked()) router.back()
  })
  watch(isMarked, (isNowMarked) => {
    if (isNowMarked && !isOpen()) void removeMark()
    if (!isNowMarked && isOpen()) close()
  })
}
