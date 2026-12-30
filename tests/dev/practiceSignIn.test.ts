import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { signInToPractice } from '../../src/dev/practiceSignIn'

/** The tab keeps this when a page is loaded again. */
let kept: Map<string, string>
beforeEach(() => {
  vi.useFakeTimers()
  kept = new Map()
})
afterEach(() => vi.useRealTimers())

/** A page that is loaded, with the user Firebase remembers. */
async function load(remembered: string | null = null, signIn = vi.fn(() => Promise.resolve())) {
  const user = ref(remembered)
  signIn.mockImplementationOnce(() => {
    user.value = 'anna'
    return Promise.resolve()
  })
  const ready = ref(false)
  const loading = signInToPractice({
    user,
    ready,
    signIn,
    storage: {
      getItem: (name) => kept.get(name) ?? null,
      setItem: (name, value) => kept.set(name, value),
      removeItem: (name) => kept.delete(name),
    },
  })
  ready.value = true
  await vi.runAllTimersAsync()
  await loading
  return user
}

it('opens signed in, and after signing out only when the page is loaded again', async () => {
  const user = await load()
  expect(user.value).toBe('anna')
  user.value = null
  // The app loads the page by itself when she signs out.
  expect((await load()).value).toBeNull()
  expect((await load()).value).toBe('anna')
})

it('signs in again when signing out did not load the page, and she does so later', async () => {
  const user = await load()
  user.value = null
  vi.advanceTimersByTime(60_000)
  expect((await load()).value).toBe('anna')
})

it('leaves another user alone', async () => {
  expect((await load('bo')).value).toBe('bo')
})
