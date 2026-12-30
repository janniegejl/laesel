import { ref, watch, type Ref } from 'vue'
import { readStored, store } from '../data/browserStorage'
import type { SortOrder } from '../logic/shelf'

const KEY = 'shelf-order'
const ORDERS: readonly SortOrder[] = ['date', 'title', 'author', 'favorite']

/** How the books are sorted, as she left it the last time in this browser. */
export function useSortOrder(): Ref<SortOrder> {
  const saved = readStored(KEY)
  const order = ref<SortOrder>(ORDERS.find((name) => name === saved) ?? 'date')
  watch(order, (chosen) => store(KEY, chosen))
  return order
}
