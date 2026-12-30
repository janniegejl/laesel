import { ref, watch, type Ref } from 'vue'
import type { SortOrder } from '../logic/shelf'

const KEY = 'shelf-order'
const ORDERS: readonly SortOrder[] = ['date', 'title', 'author', 'favorite']

/** The browser can refuse, for example in a private window. Then it is only remembered until the page is closed. */
function attempt<Result>(work: () => Result): Result | undefined {
  try {
    return work()
  } catch {
    return undefined
  }
}

/** How the books are sorted, as she left it the last time in this browser. */
export function useSortOrder(): Ref<SortOrder> {
  const saved = attempt(() => localStorage.getItem(KEY))
  const order = ref<SortOrder>(ORDERS.find((name) => name === saved) ?? 'date')
  watch(order, (chosen) => attempt(() => localStorage.setItem(KEY, chosen)))
  return order
}
