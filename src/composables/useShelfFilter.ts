import { computed, nextTick, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useLibrary } from '../data/library'
import { booksMatching, filterFrom, otherValues, type FilterKind, type ShelfFilter } from '../logic/shelfFilter'
import { HOME } from '../logic/signInPath'
import { genreNames } from '../texts/bookForm'
import { bookkeeping } from '../texts/bookkeeping'
import { bookshelf } from '../texts/bookshelf'

const nameOf = ({ by, year }: ShelfFilter, value: string): string => {
  if (by === 'club') return bookshelf.filtered.club
  if (by === 'gender') return bookkeeping.genders.names[value] ?? value
  if (by === 'month') return bookshelf.filtered.month(Number(value), year)
  return value
}

/** The part of the address that shows only some of the books, and what the shelf then shows. */
export function useShelfFilter() {
  const route = useRoute()
  const router = useRouter()
  const { books } = useLibrary()
  const filter = computed(() => filterFrom(route.query))

  /** The page with only some of the books starts at its top, and going back to the shelf finds the same place. */
  let place = 0
  watch(filter, async (now, before) => {
    if (now && !before) place = window.scrollY
    if (Boolean(now) === Boolean(before) && now?.by === before?.by) return
    await nextTick()
    window.scrollTo({ top: now ? 0 : place })
  })

  const addressOf = (by: FilterKind, value: string, year: number | 'all' = 'all') => ({
    path: HOME,
    query: { by, value, year: String(year) },
  })

  return {
    filter,
    matching: computed(() => (filter.value ? booksMatching(books.value, filter.value, genreNames) : [])),
    title: computed(() => (filter.value ? nameOf(filter.value, filter.value.value) : '')),
    others: computed(() => {
      const now = filter.value
      if (!now) return []
      const values = otherValues(books.value, now, genreNames)
      return values.length < 2 ? [] : values.map((value) => ({ value, label: nameOf(now, value) }))
    }),
    show: (by: FilterKind, value: string) => router.push(addressOf(by, value)),
    /** Another of the same kind, which is not a step to go back over. */
    choose: (value: string) => {
      const now = filter.value
      if (now) void router.replace(addressOf(now.by, value, now.year))
    },
    showAll: () => router.push(HOME),
    back: () => {
      // Opened from an address, there is nothing of the app to go back to.
      const { back: before } = (window.history.state ?? {}) as { back?: unknown }
      if (before) router.back()
      else void router.push(HOME)
    },
  }
}
