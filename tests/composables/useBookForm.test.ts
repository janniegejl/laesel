import { beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, shallowRef } from 'vue'
import { useBookForm } from '../../src/composables/useBookForm'
import { AppError } from '../../src/logic/appError'
import { newDraft } from '../../src/logic/bookForm'
import type { StoredBook } from '../../src/logic/types'
import { bookForm as texts } from '../../src/texts/bookForm'
import { errors } from '../../src/texts/errors'

const { library } = vi.hoisted(() => ({
  library: { books: {}, addBook: vi.fn(), updateBook: vi.fn() },
}))
vi.mock('../../src/data/library', () => ({ useLibrary: () => library }))

const garden: StoredBook = { id: 'a', title: 'Haven', status: 'reading' }
const books = shallowRef<StoredBook[]>([garden])
library.books = computed(() => books.value)

const show = vi.fn<(message: string, options?: { undo?: () => void; seconds?: number }) => void>()
const keep = vi.fn()
const offer = vi.fn()
const onSaved = vi.fn()
const form = shallowRef<{
  cancel: () => void
  readDraft: () => { isDirty: boolean; draft: ReturnType<typeof newDraft> }
} | null>(null)
const start = () => useBookForm({ uid: 'anna', form, show, keep, offer, onSaved })

beforeEach(() => {
  vi.resetAllMocks()
  form.value = null
})
const draft = newDraft(garden, '2026-12-30')

describe('saving', () => {
  it('closes only after it succeeds, and her text stays when it does not', async () => {
    const { open, openForm, save } = start()
    open({ bookId: 'a' })
    library.updateBook.mockRejectedValueOnce(new AppError('book-not-found'))
    await save({ title: 'Ny' })
    expect(openForm.value?.bookId).toBe('a')
    expect(show).toHaveBeenLastCalledWith(errors['book-not-found'])
    expect(onSaved).not.toHaveBeenCalled()

    await save({ title: 'Ny' })
    expect(library.updateBook).toHaveBeenLastCalledWith('a', { title: 'Ny' })
    expect(openForm.value).toBeUndefined()
    expect(show).toHaveBeenLastCalledWith(texts.messages.updated)
    expect(onSaved).toHaveBeenCalledWith({ ...garden, title: 'Ny' })
  })

  it('gives a new book its id when the form opens, so it cannot be added twice', async () => {
    const { open, openForm, save } = start()
    open()
    const id = openForm.value?.newId
    library.addBook.mockRejectedValueOnce(new AppError('unknown'))
    await save({ title: 'Fyret', status: 'read' })
    await save({ title: 'Fyret', status: 'read' })
    expect(library.addBook.mock.calls.map(([book]) => (book as StoredBook).id)).toEqual([id, id])
    expect(library.addBook).toHaveBeenLastCalledWith(expect.objectContaining({ title: 'Fyret', status: 'read' }))
    expect(show).toHaveBeenLastCalledWith(texts.messages.added('Fyret'))
  })

  it.each([undefined, 'a'])('asks her to copy her text when only loading the page again helps (%s)', async (bookId) => {
    const { open, openForm, save } = start()
    open({ bookId })
    const refuse = bookId ? library.updateBook : library.addBook
    refuse.mockRejectedValueOnce(new AppError('library-stopped'))
    await save({ title: 'Fyret' })
    expect(show).toHaveBeenLastCalledWith(texts.messages.stopped, { seconds: 15 })
    expect(openForm.value).toBeDefined()
  })

  it('leaves another form alone that was opened while it was saving', async () => {
    const { open, openForm, close, save } = start()
    open({ bookId: 'a' })
    let finish = () => {}
    library.updateBook.mockReturnValueOnce(
      new Promise<void>((done) => {
        finish = done
      }),
    )
    const saving = save({ title: 'Ny' })
    close()
    open({ newId: 'b2' })
    finish()
    await saving
    expect(openForm.value?.newId).toBe('b2')
  })

  it('is still an edit when the book has been deleted meanwhile', async () => {
    const { open, save } = start()
    open({ bookId: 'gone', draft })
    await save({ title: 'Ny' })
    expect(library.updateBook).toHaveBeenCalledOnce()
    expect(library.addBook).not.toHaveBeenCalled()
  })
})

describe('leaving', () => {
  it('says nothing when nothing is lost', () => {
    const { open, openForm, leave } = start()
    open({ bookId: 'a' })
    leave(false, draft)
    expect(openForm.value).toBeUndefined()
    expect(offer).not.toHaveBeenCalled()
  })

  it('offers what she wrote back, for the same book', () => {
    const { open, openForm, leave } = start()
    open()
    const newId = openForm.value?.newId
    leave(true, draft)
    expect(offer).toHaveBeenCalledExactlyOnceWith({ uid: 'anna', bookId: undefined, newId, draft })
  })

  it('leaves the form that is open before it opens another, with a new key', () => {
    const { open, openForm, leave } = start()
    open({ bookId: 'a' })
    const { key } = openForm.value ?? {}
    form.value = { cancel: () => leave(true, draft), readDraft: () => ({ isDirty: true, draft }) }
    open({ newId: 'b2' })
    expect(offer).toHaveBeenCalledOnce()
    expect(openForm.value).toMatchObject({ newId: 'b2' })
    expect(openForm.value?.key).not.toBe(key)
  })

  it('keeps what she is writing when the page goes away, and only then', () => {
    const { open, keepOpenDraft } = start()
    open({ bookId: 'a' })
    form.value = { cancel: () => {}, readDraft: () => ({ isDirty: false, draft }) }
    keepOpenDraft()
    expect(keep).not.toHaveBeenCalled()
    form.value = { cancel: () => {}, readDraft: () => ({ isDirty: true, draft }) }
    keepOpenDraft()
    expect(keep).toHaveBeenCalledWith({ uid: 'anna', bookId: 'a', newId: undefined, draft })
  })
})
