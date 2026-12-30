import { shallowRef, type ShallowRef } from 'vue'
import { useLibrary } from '../data/library'
import { AppError } from '../logic/appError'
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

/** What she wrote, and where it belongs. */
interface Draft {
  uid: string
  bookId: string | undefined
  newId: string | undefined
  draft: BookDraft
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
  /** For when the page goes away with the form open. What was kept, or undefined when nothing was written. */
  keepOpenDraft: () => Draft | undefined
}

let lastKey = 0
/** For a message that says what to do with her text. */
const SECONDS_TO_READ = 15

/** The book form in its dialog: opened, saved and left without losing what she wrote. */
export function useBookForm(given: {
  uid: string
  form: Readonly<ShallowRef<FormInUse | null>>
  /** Of useToast. */
  show: (message: string, options?: { seconds: number }) => void
  /** Keeps what she wrote. The page opens the form with it again when it can. */
  keep: (draft: Draft) => void
  /** Offers her to go on with it, after she has left the form. */
  offer: (draft: Draft) => void
  onSaved: (book: StoredBook) => unknown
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

  function tellProblem(error: unknown) {
    const isStopped = error instanceof AppError && error.code === 'library-stopped'
    if (isStopped) given.show(bookForm.messages.stopped, { seconds: SECONDS_TO_READ })
    else given.show(errorText(error))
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
      tellProblem(error)
    }
  }

  const draftFor = ({ bookId, newId }: OpenForm, draft: BookDraft): Draft => ({ uid: given.uid, bookId, newId, draft })

  function leave(isDirty: boolean, draft: BookDraft) {
    const left = openForm.value
    close()
    if (left && isDirty) given.offer(draftFor(left, draft))
  }

  function keepOpenDraft() {
    const { isDirty = false, draft } = given.form.value?.readDraft() ?? {}
    if (!openForm.value || !draft || !isDirty) return undefined
    const kept = draftFor(openForm.value, draft)
    given.keep(kept)
    return kept
  }

  return { openForm, open, close, save, leave, keepOpenDraft }
}
