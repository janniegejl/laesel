import { beforeEach, describe, expect, it, vi } from 'vitest'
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

beforeEach(() => {
  vi.resetAllMocks()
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
    const { choose, confirm, state } = start()
    await choose(fileOf(''))
    data.runImport.mockRejectedValueOnce(new AppError('import-interrupted'))
    await confirm()
    expect(state.value).toEqual({ step: 'idle', error: errors['import-interrupted'] })
    await choose(fileOf(''))
    await confirm()
    expect(state.value.step).toBe('done')
  })

  it('tells her when she is back that only a part came in, and tells nobody else', async () => {
    const { choose, confirm } = start()
    await choose(fileOf(''))
    data.runImport.mockRejectedValueOnce(new AppError('signed-out'))
    await confirm()
    expect(start('bo').state.value).toEqual({ step: 'idle', error: '' })
    expect(start().state.value).toEqual({ step: 'idle', error: errors['import-interrupted'] })
    // Until it is all there.
    const again = start()
    await again.choose(fileOf(''))
    await again.confirm()
    expect(start().state.value).toEqual({ step: 'idle', error: '' })
  })

  it('stops telling her so when the same file has nothing new, as it is all there then', async () => {
    const { choose, confirm } = start('dea')
    await choose(fileOf(''))
    // Only the last answer was lost.
    data.runImport.mockRejectedValueOnce(new AppError('import-interrupted'))
    await confirm()
    data.planImport.mockResolvedValueOnce({ ...plan, newBooks: [] })
    await choose(fileOf(''))
    expect(start('dea').state.value).toEqual({ step: 'idle', error: '' })
  })

  it('counts as interrupted when the page was gone before she could see what did not come along', async () => {
    const page = effectScope()
    const { choose, confirm } = page.run(() => start()) as ReturnType<typeof start>
    await choose(fileOf(''))
    const back = start()
    data.runImport.mockImplementationOnce(() => {
      page.stop()
      return Promise.resolve(result)
    })
    await confirm()
    // Also when she was back before it ended.
    expect(back.state.value).toEqual({ step: 'idle', error: errors['import-interrupted'] })
    expect(start().state.value).toEqual({ step: 'idle', error: errors['import-interrupted'] })
  })

  it('keeps nothing from the file for the next page, whoever is there', async () => {
    const { choose, state } = start('cia')
    await choose(fileOf(''))
    expect(state.value.step).toBe('plan')
    expect(start('bo').state.value).toEqual({ step: 'idle', error: '' })
    expect(start('cia').state.value).toEqual({ step: 'idle', error: '' })
  })
})
