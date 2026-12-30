import { computed, shallowRef, type WritableComputedRef } from 'vue'
import { useAuth } from '../data/auth'

type Year = number | 'all' | null

/** Of one user, so the next one does not get it. Only in memory. */
const chosen = shallowRef<{ uid: string; year: Year }>({ uid: '', year: null })

/**
 * The year she has chosen, which follows her between the pages. Null until she has chosen, and for the newest
 * year, so the pages go on into a new one.
 */
export function useChosenYear(): WritableComputedRef<Year> {
  const { user } = useAuth()
  const uid = () => user.value?.uid ?? ''
  return computed({
    get: () => (chosen.value.uid === uid() ? chosen.value.year : null),
    set: (year) => (chosen.value = { uid: uid(), year }),
  })
}
