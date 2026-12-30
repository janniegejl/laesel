import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope } from 'vue'
import type { ImportPlan, ImportResult } from '../../src/data/copy'
import { AppError } from '../../src/logic/appError'
import { account } from '../../src/texts/account'
import { errors } from '../../src/texts/errors'

const { data } = vi.hoisted(() => ({ data: { planImport: vi.fn(), runImport: vi.fn() } }))
vi.mock('../../src/data/copy', () => data)
const { useCopyIn } = await import('../../src/composables/useCopyIn')

const plan: ImportPlan = {
  uid: 'anna',
  savedOn: '2026-12-01',
  newBooks: [{ id: 'a', title: 'Haven', status: 'read' }],
  newDogEars: [],
  skipped: 0,
  differing: [],
  importsGoals: false,
  goals: null,
  unknownParts: null,
  leftOut: [],
  rejected: [],
  setAside: [],
}
const result: ImportResult = { saved: 3, refused: [], alreadyThere: [] }
const clearMessage = vi.fn()
const start = (uid = 'anna') => useCopyIn({ uid, clearMessage })
const fileOf = (text: string) => new File([text], 'Mine-boeger.html')

const stored = new Map<string, string>()
afterEach(() => vi.unstubAllGlobals())
beforeEach(() => {
  vi.resetAllMocks()
  stored.clear()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key),
  })
  data.planImport.mockResolvedValue(plan)
  data.runImport.mockResolvedValue(result)
})

describe('choosing a file', () => {
  it('ends the undo of a deleted book first, and then shows what would be saved without saving it', async () => {
    const { choose, state } = start()
    clearMessage.mockImplementation(() => expect(data.planImport).not.toHaveBeenCalled())
    const choosing = choose(fileOf('en kopi'))
    expect(clearMessage).toHaveBeenCalledOnce()
    expect(state.value.step).toBe('reading')
    await choosing
    expect(data.planImport).toHaveBeenCalledWith('en kopi')
    expect(state.value).toEqual({ step: 'plan', plan })
    expect(data.runImport).not.toHaveBeenCalled()
  })

  it('never opens a file that is far too large to be a copy', async () => {
    const { choose, state } = start()
    const file = fileOf('')
    Object.defineProperty(file, 'size', { value: 3_000_000_000 })
    const text = vi.spyOn(file, 'text')
    await choose(file)
    expect(text).not.toHaveBeenCalled()
    expect(state.value).toEqual({ step: 'idle', error: account.copy.tooLargeFile })
  })

  it('says so when the file is something else, or can no longer be read', async () => {
    const { choose, state } = start()
    data.planImport.mockRejectedValueOnce(new AppError('not-a-copy'))
    await choose(fileOf('damaged'))
    expect(state.value).toEqual({ step: 'idle', error: errors['not-a-copy'] })
    const gone = fileOf('')
    vi.spyOn(gone, 'text').mockRejectedValue(new DOMException('', 'NotReadableError'))
    await choose(gone)
    expect(state.value).toEqual({ step: 'idle', error: account.copy.fileGone })
  })
})

describe('saving it', () => {
  it('follows the progress and keeps the plan together with the result', async () => {
    const { choose, confirm, state } = start()
    await choose(fileOf(''))
    let finish: (value: ImportResult) => void = () => {}
    data.runImport.mockImplementation((_, onProgress: (progress: object) => void) => {
      onProgress({ done: 1, total: 3 })
      return new Promise((done) => {
        finish = done
      })
    })
    const saving = confirm()
    expect(state.value).toEqual({ step: 'importing', done: 1, total: 3 })
    // A second click changes nothing.
    await confirm()
    expect(data.runImport).toHaveBeenCalledOnce()
    finish(result)
    await saving
    expect(state.value).toEqual({ step: 'done', plan, result })
  })

  it('can be tried again with the same file after an interruption', async () => {
    const { choose, confirm, state, halfIn } = start()
    await choose(fileOf(''))
    data.runImport.mockRejectedValueOnce(new AppError('import-interrupted'))
    await confirm()
    // The reminder says it, and there is no other message about the same.
    expect([state.value, halfIn.value]).toEqual([{ step: 'idle', error: '' }, ['2026-12-01']])
    await choose(fileOf(''))
    await confirm()
    expect(state.value.step).toBe('done')
    expect(halfIn.value).toEqual([])
  })

  it('keeps nothing from the file for the next page, whoever is there', async () => {
    const { choose, state } = start('cia')
    await choose(fileOf(''))
    expect(state.value.step).toBe('plan')
    expect(start('bo').state.value).toEqual({ step: 'idle', error: '' })
    expect(start('cia').state.value).toEqual({ step: 'idle', error: '' })
  })
})

describe('the reminder that a copy is only half in', () => {
  const interrupt = async (page = start(), code: 'import-interrupted' | 'signed-out' = 'import-interrupted') => {
    await page.choose(fileOf(''))
    data.runImport.mockRejectedValueOnce(new AppError(code))
    await page.confirm()
    return page
  }

  it('stands in this browser for her only, with nothing but the day', async () => {
    await interrupt(start(), 'signed-out')
    expect([...stored]).toEqual([['copy-half-in-anna', '["2026-12-01"]']])
    expect(start('bo').halfIn.value).toEqual([])
    expect(start().halfIn.value).toEqual(['2026-12-01'])
  })

  it('stays after another file, a wrong one, and a plan she does not want', async () => {
    const page = await interrupt()
    await page.choose(fileOf(''))
    page.close()
    data.planImport.mockRejectedValueOnce(new AppError('not-a-copy'))
    await page.choose(fileOf('damaged'))
    expect(page.state.value).toEqual({ step: 'idle', error: errors['not-a-copy'] })
    data.planImport.mockResolvedValueOnce({ ...plan, savedOn: '2025-05-05', newBooks: [] })
    await page.choose(fileOf('all there'))
    data.planImport.mockResolvedValueOnce({ ...plan, savedOn: '2025-05-05' })
    await page.choose(fileOf('another'))
    await page.confirm()
    expect(page.state.value.step).toBe('done')
    expect(page.halfIn.value).toEqual(['2026-12-01'])
  })

  it('goes when the same file has nothing new, as only the last answer was lost', async () => {
    const page = await interrupt()
    data.planImport.mockResolvedValueOnce({ ...plan, newBooks: [] })
    await page.choose(fileOf(''))
    expect(start().halfIn.value).toEqual([])
  })

  it('goes when she has seen the result, also when some of the copy was refused, as the rest never comes', async () => {
    const page = await interrupt()
    data.runImport.mockResolvedValueOnce({ ...result, refused: [{ kind: 'book', id: 'a', title: 'Haven' }] })
    await page.choose(fileOf(''))
    await page.confirm()
    expect([page.halfIn.value, stored.size]).toEqual([[], 0])
  })

  it('goes when she says that it is all right', async () => {
    const page = await interrupt()
    page.accept('2026-12-01')
    expect([page.halfIn.value, start().halfIn.value, stored.size]).toEqual([[], [], 0])
  })

  it('is there from the first record, as the tab can be closed at any time', async () => {
    const page = start()
    await page.choose(fileOf(''))
    const sizes: number[] = []
    data.runImport.mockImplementationOnce((_, onProgress: (progress: object) => void) => {
      sizes.push(stored.size)
      onProgress({ done: 0, total: 3 })
      sizes.push(stored.size)
      return Promise.resolve(result)
    })
    await page.confirm()
    expect([...sizes, stored.size]).toEqual([0, 1, 0])
  })

  it('is not there when it stopped before anything was saved', async () => {
    const page = start()
    await page.choose(fileOf(''))
    data.runImport.mockRejectedValueOnce(new AppError('offline'))
    await page.confirm()
    expect(page.state.value).toEqual({ step: 'idle', error: errors.offline })
    expect(page.halfIn.value).toEqual([])
  })

  it('comes when the page was gone before she could see what did not come along', async () => {
    const scope = effectScope()
    const page = scope.run(() => start()) as ReturnType<typeof start>
    await page.choose(fileOf(''))
    const back = start()
    data.runImport.mockImplementationOnce(() => {
      scope.stop()
      return Promise.resolve(result)
    })
    await page.confirm()
    // Also when she was back before it ended.
    expect(back.halfIn.value).toEqual(['2026-12-01'])
  })

  it('holds for each of two copies', async () => {
    const page = await interrupt()
    data.planImport.mockResolvedValueOnce({ ...plan, savedOn: '' })
    await interrupt(page)
    expect(page.halfIn.value).toEqual(['2026-12-01', ''])
    page.accept('2026-12-01')
    expect(page.halfIn.value).toEqual([''])
  })

  it.each([
    ['refuses everything', { getItem: 1, setItem: 1, removeItem: 1 }],
    ['has no room', { setItem: 1 }],
  ])('works until the page is closed when the browser %s', async (_, refused) => {
    const refuse = () => {
      throw new DOMException('', 'QuotaExceededError')
    }
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      removeItem: () => {},
      ...Object.fromEntries(Object.keys(refused).map((name) => [name, refuse])),
    })
    await interrupt(start('eva'))
    const back = start('eva')
    expect(back.halfIn.value).toEqual(['2026-12-01'])
    back.forget()
    expect(start('eva').halfIn.value).toEqual([])
  })

  it('is not stopped by something else that stands in its place', () => {
    stored.set('copy-half-in-ida', '{"')
    expect(start('ida').halfIn.value).toEqual([])
    stored.set('copy-half-in-ida', '[1, "2026-12-01"]')
    expect(start('ida').halfIn.value).toEqual(['2026-12-01'])
  })
})
