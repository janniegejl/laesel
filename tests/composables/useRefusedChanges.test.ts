import { beforeEach, expect, it, vi } from 'vitest'
import { shallowRef } from 'vue'
import { useRefusedChanges } from '../../src/composables/useRefusedChanges'
import type { RefusedChange } from '../../src/data/library'
import type { StoredBook } from '../../src/logic/types'
import { refused as texts } from '../../src/texts/refused'

const { library } = vi.hoisted(() => ({
  library: {} as Record<string, unknown> & { forgetRefused: ReturnType<typeof vi.fn> },
}))
vi.mock('../../src/data/library', () => ({ useLibrary: () => library }))

const garden: StoredBook = { id: 'a', title: 'Haven', status: 'read', author: 'Ida Lund' }
const change: RefusedChange = {
  uid: 'anna',
  bookId: 'a',
  book: { ...garden, review: 'En lang tanke' },
  changes: { review: 'En lang tanke' },
}
const books = shallowRef<StoredBook[]>([])
const loaded = shallowRef(true)
const hasStopped = shallowRef(false)
const refusedChanges = shallowRef<RefusedChange[]>([])
const keep = vi.fn()
const start = () => useRefusedChanges({ keep })

beforeEach(() => {
  books.value = [garden]
  loaded.value = true
  hasStopped.value = false
  refusedChanges.value = [change]
  keep.mockReset()
  library.forgetRefused = vi.fn()
  Object.assign(library, { books, loaded, hasStopped, refusedChanges })
})

it('opens her words in the book, and only then forgets them', () => {
  const { notices, take } = start()
  expect(notices.value.map(({ text }) => text)).toEqual([texts.again('Haven')])
  library.forgetRefused.mockImplementation(() => expect.soft(keep).toHaveBeenCalledOnce())
  take(change)
  expect(library.forgetRefused).toHaveBeenCalledOnce()
  expect(keep.mock.calls[0]?.[0]).toMatchObject({
    uid: 'anna',
    bookId: 'a',
    newId: undefined,
    draft: { isNew: false, values: { review: 'En lang tanke' } },
  })
})

it('opens them as a new book with all that was known when the book is gone', () => {
  books.value = []
  const { notices, take } = start()
  expect(notices.value.map(({ text }) => text)).toEqual([texts.gone('Haven')])
  take(change)
  const kept = keep.mock.calls[0]?.[0] as { bookId?: string; newId?: string; draft: unknown }
  expect(kept.bookId).toBeUndefined()
  // The id of a deleted book must not come back on another device, so the form makes one.
  expect(kept.newId).toBeUndefined()
  expect(kept.draft).toMatchObject({ isNew: true, values: { author: 'Ida Lund', review: 'En lang tanke' } })
})

it('waits for the books before it says that one is gone', () => {
  books.value = []
  loaded.value = false
  expect(start().notices.value).toEqual([])
})

it('lets her copy the text when a list has stopped, where trying again is no help', () => {
  books.value = []
  loaded.value = false
  hasStopped.value = true
  const { notices, take } = start()
  expect(notices.value.map(({ text }) => text)).toEqual([texts.stopped('Haven')])
  // A form for a book that never comes would never open.
  take(change)
  expect(keep.mock.calls[0]?.[0]).toMatchObject({ bookId: undefined })
})
