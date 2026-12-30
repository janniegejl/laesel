import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { TooMuchUnreadableError } from '../../src/logic/backup'
import { copy } from '../../src/texts/copy'
import { errors } from '../../src/texts/errors'

const { data } = vi.hoisted(() => ({ data: { exportCopy: vi.fn() } }))
vi.mock('../../src/data/copy', () => data)
const { useCopyOut } = await import('../../src/composables/useCopyOut')

const download = vi.fn<(filename: string, html: string) => void>()
const stored = new Map<string, string>()
const start = (uid = 'anna') => useCopyOut({ uid, download, today: () => '2026-12-30' })

beforeEach(() => {
  vi.resetAllMocks()
  stored.clear()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key),
  })
  data.exportCopy.mockResolvedValue({ filename: 'Mine-boeger-2026-12-30.html', html: '<p>', unreadable: 0 })
})
afterEach(() => vi.unstubAllGlobals())

it('gives the file, and remembers the day for this user only', async () => {
  const { save, outcome, savedOn } = start()
  expect(savedOn.value).toBe('')
  await save()
  expect(download).toHaveBeenCalledWith('Mine-boeger-2026-12-30.html', '<p>')
  expect(outcome.value).toEqual({ message: copy.sent('Mine-boeger-2026-12-30.html'), details: '', isError: false })
  expect(start().savedOn.value).toBe('2026-12-30')
  // Someone else must not believe that they have a copy.
  expect(start('bo').savedOn.value).toBe('')
  start().forget()
  expect(start().savedOn.value).toBe('')
})

it('says no more than it knows, as a browser never tells whether it kept the file', async () => {
  const { save, outcome } = start()
  await save()
  expect(outcome.value?.message).toBe(
    'Kopien er sendt til din browser. Se efter, at Mine-boeger-2026-12-30.html ligger i Overførsler, før du stoler på den.',
  )
})

it('says how much of it does not show in Læsel', async () => {
  data.exportCopy.mockResolvedValue({ filename: 'x', html: '', unreadable: 2 })
  const { save, outcome } = start()
  await save()
  expect(outcome.value).toEqual({ message: copy.sent('x'), details: copy.unreadable(2), isError: false })
})

it('says that a book she has just deleted is in it', async () => {
  data.exportCopy.mockResolvedValue({ filename: 'x', html: '', unreadable: 2, waitingToBeDeleted: 1 })
  const { save, outcome } = start()
  await save()
  expect(outcome.value?.details).toBe(`${copy.unreadable(2)} ${copy.waitingToBeDeleted(1)}`)
})

it('gives no file and remembers nothing when it fails', async () => {
  data.exportCopy.mockRejectedValue(new TooMuchUnreadableError(3))
  const { save, outcome, savedOn } = start()
  await save()
  expect(download).not.toHaveBeenCalled()
  expect(savedOn.value).toBe('')
  expect(outcome.value).toEqual({
    message: errors['too-much-unreadable'],
    details: copy.tooMuchUnreadable(3),
    isError: true,
  })
})
