import { computed, onMounted, ref, watch, type ComputedRef, type WatchSource } from 'vue'

/**
 * Room below the end of the page for what lies over it, so she can scroll the last button free. It is kept until the
 * next page: taken away again, it would move what she is looking at.
 */
export function useRoomBelow(find: () => Element | null | undefined, when: WatchSource[]): ComputedRef<string> {
  const height = ref(0)
  const measure = () => {
    const box = find()
    if (box) height.value = Math.max(height.value, window.innerHeight - box.getBoundingClientRect().top)
  }
  onMounted(measure)
  watch(when, measure, { flush: 'post' })
  return computed(() => (height.value > 0 ? `${Math.ceil(height.value)}px` : ''))
}
