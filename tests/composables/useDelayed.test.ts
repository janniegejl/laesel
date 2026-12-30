import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'
import { useDelayed } from '../../src/composables/useDelayed'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

it('is only true when it has lasted longer than the delay, and false at once afterwards', async () => {
  const source = ref(false)
  const scope = effectScope()
  const isLate = scope.run(() => useDelayed(() => source.value, 2000))
  const set = async (value: boolean) => {
    source.value = value
    await nextTick()
  }
  await set(true)
  vi.advanceTimersByTime(1999)
  expect(isLate?.value).toBe(false)
  // Saved in time, so the next change gets the whole delay.
  await set(false)
  await set(true)
  vi.advanceTimersByTime(1999)
  expect(isLate?.value).toBe(false)
  vi.advanceTimersByTime(2)
  expect(isLate?.value).toBe(true)
  await set(false)
  expect(isLate?.value).toBe(false)

  await set(true)
  scope.stop()
  expect(vi.getTimerCount()).toBe(0)
})
