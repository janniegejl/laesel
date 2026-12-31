import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useLibrary } from '../data/library'

/**
 * The view of one book, which stands in the address. So every way out of it, to an author, to the dog-ears or to
 * the form, leads back to the book.
 */
export function useBookView() {
  const route = useRoute()
  const router = useRouter()
  const { books } = useLibrary()

  const book = computed(() => books.value.find(({ id }) => id === route.query.view))

  return {
    book,
    isTurned: computed(() => route.query.side === 'back'),
    show: (id: string, side?: 'back') => void router.push({ query: { ...route.query, view: id, side } }),
    close: () => {
      if (route.query.view === undefined) return
      // Opened from an address, there is nothing to go back to.
      const { back } = (window.history.state ?? {}) as { back?: unknown }
      if (back) router.back()
      else void router.replace({ query: { ...route.query, view: undefined, side: undefined } })
    },
  }
}
