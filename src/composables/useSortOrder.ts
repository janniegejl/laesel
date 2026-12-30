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

const RAINBOW = 'shelf-rainbow'

/** Whether the shelf is sorted by color, as she left it. The list below is sorted by itself. */
export function useShelfRainbow(): Ref<boolean> {
  const isRainbow = ref(readStored(RAINBOW) === '1')
  watch(isRainbow, (chosen) => store(RAINBOW, chosen ? '1' : null))
  return isRainbow
}
