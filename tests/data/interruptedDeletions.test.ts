import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const stored = new Map<string, string>()
const refuse = () => {
  throw new DOMException('', 'SecurityError')
}
/** As after the page is loaded again. */
async function load() {
  vi.resetModules()
  const { interruptedDeletionOf } = await import('../../src/data/interruptedDeletions')
  return interruptedDeletionOf
}
beforeEach(() => {
  stored.clear()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key),
  })
})
afterEach(() => vi.unstubAllGlobals())

it('is known after the page is loaded again, for that user only, also when the tab was closed in the middle', async () => {
  const anna = (await load())('anna')
  anna.begin()
  // Not told while it is going on.
  expect(anna.isInterrupted.value).toBe(false)
  const again = await load()
  expect([again('anna').isInterrupted.value, again('bo').isInterrupted.value]).toEqual([true, false])
  expect([...stored.keys()]).toEqual(['deletion-interrupted-anna'])
})

it('is what it was before when an attempt ends without deleting anything', async () => {
  const anna = (await load())('anna')
  anna.begin()
  anna.end('nothing-deleted')
  expect([anna.isInterrupted.value, stored.size]).toEqual([false, 0])
  anna.begin()
  anna.end('interrupted')
  anna.begin()
  anna.end('nothing-deleted')
  expect([anna.isInterrupted.value, stored.size]).toEqual([true, 1])
  anna.forget()
  expect([anna.isInterrupted.value, stored.size]).toEqual([false, 0])
})

it('lasts until the page is closed when the browser refuses to keep it', async () => {
  vi.stubGlobal('localStorage', { getItem: refuse, setItem: refuse, removeItem: refuse })
  const of = await load()
  of('anna').begin()
  of('anna').end('interrupted')
  expect(of('anna').isInterrupted.value).toBe(true)
})
