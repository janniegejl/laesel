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
const exit = useSafeExit({ clearMessage: () => log.push('clear message'), hasDraft: () => hasDraft })

beforeEach(() => {
  vi.useFakeTimers()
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

  it('asks when a deletion could not be sent', async () => {
    state.finish = () => Promise.reject(new AppError('library-stopped'))
    void exit.signOut()
    await pass(60_000)
    expect(exit.question.value).toBe('sign-out')
    expect(log).not.toContain('sign out')
  })

  it.each([
    ['was writing', () => (hasDraft = true)],
    [
      'has changes that were not sent',
      () => {
        unsaved.value = true
        error.value = [{ kind: 'unsent' }]
      },
    ],
  ])('signs out and leaves the page as it is when another user %s', async (_, arrange) => {
    arrange()
    void exit.signOut()
    await pass(60_000)
    expect(exit.question.value).toBeNull()
    // Only that user can save it, by signing in here again.
    expect(log).toEqual(['clear message', 'finish deletes', 'sign out'])
    expect(exit.isLeaving.value).toBe(false)
    expect(exit.isWaiting.value).toBe(false)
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
