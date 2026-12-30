import { shallowRef, type ShallowRef } from 'vue'
import { useLibrary } from '../data/library'
import type { BookDraft } from '../logic/bookForm'
import { createId } from '../logic/ids'
import type { StoredBook } from '../logic/types'
import { bookForm } from '../texts/bookForm'
import { errorText } from '../texts/errorText'

/** Which book the form is for. A new one has a newId, and one that is stored has a bookId. */
interface Target {
  bookId: string | undefined
  newId: string | undefined
  /** What she wrote before, to go on with. */
  draft?: BookDraft
}

export interface OpenForm extends Target {
  /** Another for each opening, so a form never gets the book of another. */
  key: number
}

/** What the page uses of BookForm.vue. */
export interface FormInUse {
  cancel: () => void
  readDraft: () => { isDirty: boolean; draft: BookDraft }
}

export interface UseBookForm {
  /** Undefined when no form is open. */
  openForm: Readonly<ShallowRef<OpenForm | undefined>>
  /** Without a target for a new book. */
  open: (target?: Partial<Target>) => void
  close: () => void
  save: (changes: Partial<StoredBook>) => Promise<void>
  /** For `cancel` from the form. */
  leave: (isDirty: boolean, draft: BookDraft) => void
  /** For when the page goes away with the form open. True when there was something to keep. */
  keepOpenDraft: () => boolean
}

let lastKey = 0

/** The book form in its dialog: opened, saved and left without losing what she wrote. */
export function useBookForm(given: {
  uid: string
  form: Readonly<ShallowRef<FormInUse | null>>
  /** Of useToast. */
  show: (message: string, options?: { undo: () => void }) => void
  /** Keeps what she wrote. The page opens the form with it again when it can. */
  keep: (draft: { uid: string; bookId: string | undefined; newId: string | undefined; draft: BookDraft }) => void
  onSaved: (book: StoredBook) => void
}): UseBookForm {
  const { books, addBook, updateBook } = useLibrary()
  const openForm = shallowRef<OpenForm>()

  function open({ bookId, newId, draft }: Partial<Target> = {}) {
    // It can be opened by Fortryd while another form is open. That one is left first, so its text is kept too.
    given.form.value?.cancel()
    lastKey += 1
    // Made here and not when it is saved, so saving twice cannot give two books.
    const id = bookId === undefined ? (newId ?? createId()) : undefined
    openForm.value = { key: lastKey, bookId, newId: id, ...(draft && { draft }) }
  }
  const close = () => {
    openForm.value = undefined
  }

  /** The book as it is afterwards. */
  async function store({ bookId, newId = '' }: OpenForm, changes: Partial<StoredBook>): Promise<StoredBook> {
    if (bookId === undefined) {
      const book = { title: '', status: 'reading' as const, ...changes, id: newId, addedAt: Date.now() }
      await addBook(book)
      return book
    }
    const before = books.value.find(({ id }) => id === bookId)
    await updateBook(bookId, changes)
    return { title: '', status: 'reading', ...before, ...changes, id: bookId }
  }

  async function save(changes: Partial<StoredBook>) {
    const saving = openForm.value
    if (!saving) return
    try {
      const book = await store(saving, changes)
      // She can have left it meanwhile and opened another.
      if (openForm.value === saving) close()
      const { updated, added } = bookForm.messages
      given.show(saving.bookId === undefined ? added(book.title) : updated)
      given.onSaved(book)
    } catch (error) {
      // The form stays open with everything she wrote.
      given.show(errorText(error))
    }
  }

  const keep = ({ bookId, newId }: OpenForm, draft: BookDraft) => given.keep({ uid: given.uid, bookId, newId, draft })

  function leave(isDirty: boolean, draft: BookDraft) {
    const left = openForm.value
    close()
    if (left && isDirty) given.show(bookForm.messages.unsaved, { undo: () => keep(left, draft) })
  }

  function keepOpenDraft() {
    const { isDirty = false, draft } = given.form.value?.readDraft() ?? {}
    if (!openForm.value || !draft || !isDirty) return false
    keep(openForm.value, draft)
    return true
  }

  return { openForm, open, close, save, leave, keepOpenDraft }
}
