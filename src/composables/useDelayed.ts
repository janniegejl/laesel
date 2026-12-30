import { onScopeDispose, readonly, ref, watch, type Ref } from 'vue'

/** True when `source` has been true for longer than the delay, and false again as soon as it is. */
export function useDelayed(source: () => boolean, delayMs: number): Readonly<Ref<boolean>> {
  const isLate = ref(false)
  let timer: ReturnType<typeof setTimeout> | undefined
  watch(
    source,
    (isOn) => {
      clearTimeout(timer)
      isLate.value = false
      if (isOn) timer = setTimeout(() => (isLate.value = true), delayMs)
    },
    { immediate: true },
  )
  onScopeDispose(() => clearTimeout(timer))
  return readonly(isLate)
}
