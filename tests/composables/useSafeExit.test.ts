import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '../../src/logic/appError'

/** What happened, in order. */
const { log, state } = vi.hoisted(() => ({
  log: [] as string[],
  state: { finish: (): unknown => undefined, signOut: (): unknown => undefined },
}))

vi.mock('../../src/data/library', async () => {
  const { computed, ref } = await import('vue')
  const unsaved = ref(false)
  const error = ref<{ kind: string }[] | null>(null)
  const finishWaitingDeletes = () => {
    log.push('finish deletes')
    return Promise.resolve().then(() => state.finish())
  }
  return {
    unsaved,
    error,
    useLibrary: () => ({ error, hasUnsavedChanges: computed(() => unsaved.value), finishWaitingDeletes }),
  }
})
vi.mock('../../src/data/auth', async () => {
  const { ref } = await import('vue')
  const user = ref<{ uid: string } | null>(null)
  const signOut = () => {
    log.push('sign out')
    return Promise.resolve().then(() => state.signOut())
  }
  return { user, useAuth: () => ({ user, signOut }) }
})
const { unsaved, error } = (await import('../../src/data/library')) as unknown as {
  unsaved: { value: boolean }
  error: { value: { kind: string }[] | null }
}
const { user } = (await import('../../src/data/auth')) as unknown as { user: { value: { uid: string } | null } }
const { useSafeExit } = await import('../../src/composables/useSafeExit')

let hasDraft = false
let isOnline = true
const exit = useSafeExit({ clearMessage: () => log.push('clear message'), hasDraft: () => hasDraft })

beforeEach(() => {
  vi.useFakeTimers()
  isOnline = true
  vi.stubGlobal('fetch', () => (isOnline ? Promise.resolve(new Response()) : Promise.reject(new TypeError('offline'))))
  vi.stubGlobal('location', { assign: (to: string) => log.push(`load ${to}`), reload: () => log.push('reload') })
  log.length = 0
  state.finish = () => {}
  state.signOut = () => {}
  unsaved.value = false
  error.value = null
  user.value = { uid: 'anna' }
  hasDraft = false
  exit.stay()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms)

describe('signing out', () => {
  it('sends what waits, waits until it is saved, and then loads the page again', async () => {
    state.finish = () => (unsaved.value = true)
    void exit.signOut()
    await pass(1000)
    expect(exit.isWaiting.value).toBe(true)
    expect(log).toEqual(['clear message', 'finish deletes'])
    unsaved.value = false
    await pass(0)
    expect(log).toEqual(['clear message', 'finish deletes', 'sign out', 'load /'])
    expect(exit.isLeaving.value).toBe(true)
  })

  it('asks when it could not be saved, and she can stay', async () => {
    unsaved.value = true
    void exit.signOut()
    await pass(60_000)
    expect(exit.question.value).toBe('sign-out')
    expect(log).not.toContain('sign out')
    exit.stay()
    expect(exit.question.value).toBeNull()
    expect(exit.isWaiting.value).toBe(false)
  })

  it('leaves without what is not saved only when she says so', async () => {
    unsaved.value = true
    void exit.signOut()
    await pass(60_000)
    await exit.leave()
    expect(log.slice(-2)).toEqual(['sign out', 'load /'])
    // The browser must not ask her once more.
    expect(exit.isLeaving.value).toBe(true)
  })

  it('never goes to the error page of the browser without a connection, and stays in the app instead', async () => {
    unsaved.value = true
    isOnline = false
    void exit.signOut()
    await pass(60_000)
    void exit.leave()
    await pass(5000)
    expect(log.slice(-1)).toEqual(['sign out'])
    // App.vue shows the sign-in page.
    expect(exit.isLeaving.value).toBe(false)
    expect(exit.question.value).toBeNull()
  })

  it('does not wait for ever for an answer about the connection', async () => {
    vi.stubGlobal('fetch', () => new Promise(() => {}))
    void exit.signOut()
    await pass(5000)
    expect(log.slice(-1)).toEqual(['sign out'])
  })

  it('asks when a deletion could not be sent', async () => {
    state.finish = () => Promise.reject(new AppError('library-stopped'))
    void exit.signOut()
    await pass(60_000)
    expect(exit.question.value).toBe('sign-out')
    expect(log).not.toContain('sign out')
  })

  it('signs out and leaves the page as it is when another user was writing', async () => {
    hasDraft = true
    void exit.signOut()
    await pass(60_000)
    expect(exit.question.value).toBeNull()
    // Only that user can save it, by signing in here again.
    expect(log).toEqual(['clear message', 'finish deletes', 'sign out'])
    expect(exit.isLeaving.value).toBe(false)
    expect(exit.isWaiting.value).toBe(false)
  })

  it.each([
    ['text is kept', () => (hasDraft = true)],
    ['another user has changes that were not sent', () => (error.value = [{ kind: 'unsent' }])],
  ])('asks first when something is not saved and %s, and never loads the page again then', async (_, arrange) => {
    unsaved.value = true
    arrange()
    void exit.signOut()
    await pass(60_000)
    expect(exit.question.value).toBe('sign-out')
    expect(log).not.toContain('sign out')
    await exit.leave()
    expect(log).toEqual(['clear message', 'finish deletes', 'sign out'])
    expect(exit.isLeaving.value).toBe(false)
    expect(exit.question.value).toBeNull()
  })

  it('never loads the page again when she was signed out in another tab meanwhile', async () => {
    unsaved.value = true
    void exit.signOut()
    await pass(1000)
    user.value = null
    await pass(60_000)
    expect(exit.question.value).toBeNull()
    expect(exit.isWaiting.value).toBe(false)
    expect(log).toEqual(['clear message', 'finish deletes'])
  })

  it('never loads the page again when that happens while she is asked', async () => {
    unsaved.value = true
    void exit.signOut()
    await pass(60_000)
    user.value = null
    await exit.leave()
    expect(log).toEqual(['clear message', 'finish deletes'])
    expect(exit.isLeaving.value).toBe(false)
  })

  it('stays when it fails, and can be tried again', async () => {
    state.signOut = () => {
      throw new AppError('unknown')
    }
    await expect(exit.signOut()).rejects.toThrow('unknown')
    expect(exit.isLeaving.value).toBe(false)
    expect(log).not.toContain('load /')
    state.signOut = () => {}
    await exit.signOut()
    expect(log).toContain('load /')
  })

  it('happens once, however often she clicks', async () => {
    unsaved.value = true
    void exit.signOut()
    void exit.signOut()
    unsaved.value = false
    await pass(60_000)
    expect(log.filter((entry) => entry === 'sign out')).toHaveLength(1)
  })
})

describe('loading the page again', () => {
  it('is not done without a connection, as nothing would come', async () => {
    isOnline = false
    await expect(exit.loadAgain()).rejects.toThrow('offline')
    expect(log).not.toContain('reload')
    expect(exit.isLeaving.value).toBe(false)
  })

  it('is as careful, and she stays signed in', async () => {
    await exit.loadAgain()
    expect(log).toEqual(['clear message', 'finish deletes', 'reload'])
    exit.stay()
    unsaved.value = true
    void exit.loadAgain()
    await pass(60_000)
    expect(exit.question.value).toBe('reload')
    exit.stay()
    unsaved.value = false
    hasDraft = true
    void exit.loadAgain()
    await pass(60_000)
    expect(exit.question.value).toBe('reload')
    expect(log.filter((entry) => entry === 'reload')).toHaveLength(1)
  })
})
