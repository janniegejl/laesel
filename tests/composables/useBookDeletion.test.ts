import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useBookDeletion } from '../../src/composables/useBookDeletion'
import { useToast } from '../../src/composables/useToast'
import { AppError } from '../../src/logic/appError'
import { bookForm } from '../../src/texts/bookForm'
import { errors } from '../../src/texts/errors'

const { library } = vi.hoisted(() => ({
  library: { deleteBook: vi.fn(), restoreBook: vi.fn(), finishDeleting: vi.fn() },
}))
vi.mock('../../src/data/library', () => ({ useLibrary: () => library }))

const deleted = { uid: 'anna', bookId: 'a' }
const garden = { id: 'a', title: 'Haven', status: 'read' as const }
const toast = useToast()
const onHidden = vi.fn()
const onRestored = vi.fn()
const { remove } = useBookDeletion({ show: toast.show })
const settle = () =>
  new Promise<void>((done) => {
    setTimeout(done)
  })

beforeEach(() => {
  toast.clear()
  vi.resetAllMocks()
  library.deleteBook.mockResolvedValue(deleted)
  library.restoreBook.mockResolvedValue(undefined)
  library.finishDeleting.mockResolvedValue(undefined)
})
const removeGarden = () => remove(garden, 2, { onHidden, onRestored })

describe('deleting a book', () => {
  it('takes it off the shelf before the message appears, and deletes it when that is gone', async () => {
    onHidden.mockImplementation(() => {
      expect(library.deleteBook).toHaveBeenCalledWith('a')
      expect(toast.message.value).toBe('')
    })
    await removeGarden()
    expect(onHidden).toHaveBeenCalledOnce()
    expect(toast.message.value).toBe(bookForm.messages.deleted(garden.title, 2))
    expect(library.finishDeleting).not.toHaveBeenCalled()
    toast.show('Noget andet')
    // The library only knows the object it gave.
    expect(library.finishDeleting.mock.calls[0]?.[0]).toBe(deleted)
    expect(library.restoreBook).not.toHaveBeenCalled()
  })

  it('can be undone, and is then never deleted', async () => {
    await removeGarden()
    toast.undo()
    await settle()
    expect(library.restoreBook.mock.calls[0]?.[0]).toBe(deleted)
    expect(onRestored).toHaveBeenCalledOnce()
    toast.clear()
    expect(library.finishDeleting).not.toHaveBeenCalled()
  })

  it('tells when any part of it goes wrong', async () => {
    library.deleteBook.mockRejectedValueOnce(new AppError('offline'))
    await removeGarden()
    expect(onHidden).not.toHaveBeenCalled()
    expect(toast.message.value).toBe(errors.offline)

    library.restoreBook.mockRejectedValueOnce(new AppError('book-not-found'))
    await removeGarden()
    toast.undo()
    await settle()
    expect(onRestored).not.toHaveBeenCalled()
    expect(toast.message.value).toBe(errors['book-not-found'])

    library.finishDeleting.mockRejectedValueOnce(new AppError('library-stopped'))
    await removeGarden()
    toast.clear()
    await settle()
    expect(toast.message.value).toBe(errors['library-stopped'])
  })
})
