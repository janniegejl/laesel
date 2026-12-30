// The whole app with an imitation of the database: signing in, the shelf, the form and its dialog together.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import type { LibraryProblem } from '../../src/data/library'
import { newDraft } from '../../src/logic/bookForm'
import type { StoredBook } from '../../src/logic/types'

vi.mock('../../src/data/auth', async () => {
  const { ref } = await import('vue')
  const user = ref<{ uid: string; email: string } | null>(null)
  const signOut = vi.fn(() => {
    user.value = null
    return Promise.resolve()
  })
  return { useAuth: () => ({ user, ready: ref(true), signOut, signIn: vi.fn(), signUp: vi.fn() }) }
})
vi.mock('../../src/data/library', async () => {
  const { computed, ref } = await import('vue')
  const all = ref<StoredBook[]>([])
  const hidden = ref<string[]>([])
  const loaded = ref(true)
  const error = ref<LibraryProblem[] | null>(null)
  const hasUnsavedChanges = ref(false)
  const library = {
    all,
    loaded,
    error,
    hasUnsavedChanges,
    books: computed(() => all.value.filter(({ id }) => !hidden.value.includes(id))),
    dogEars: computed(() => []),
    addBook: vi.fn((book: StoredBook) => {
      all.value = [...all.value, book]
      return Promise.resolve()
    }),
    updateBook: vi.fn((id: string, changes: Partial<StoredBook>) => {
      all.value = all.value.map((book) => (book.id === id ? { ...book, ...changes } : book))
      return Promise.resolve()
    }),
    deleteBook: vi.fn((id: string) => {
      hidden.value = [...hidden.value, id]
      return Promise.resolve({ uid: 'anna', bookId: id })
    }),
    restoreBook: vi.fn(() => {
      hidden.value = []
      return Promise.resolve()
    }),
    finishDeleting: vi.fn(() => Promise.resolve()),
    finishWaitingDeletes: vi.fn(() => Promise.resolve()),
  }
  return { useLibrary: () => library }
})

const { default: App } = await import('../../src/App.vue')
const { router } = await import('../../src/router')
const { useAuth } = await import('../../src/data/auth')
const { useLibrary } = await import('../../src/data/library')
const { useKeptDrafts } = await import('../../src/composables/useKeptDrafts')
const { useToast } = await import('../../src/composables/useToast')

const { user } = useAuth() as unknown as { user: { value: { uid: string; email: string } | null } }
const library = useLibrary() as unknown as {
  all: { value: StoredBook[] }
  loaded: { value: boolean }
  hasUnsavedChanges: { value: boolean }
  error: { value: LibraryProblem[] | null }
} & Record<'addBook' | 'updateBook' | 'finishDeleting', ReturnType<typeof vi.fn>>
const toast = useToast()

const anna = { uid: 'anna', email: 'anna@example.com' }
const garden: StoredBook = { id: 'a', title: 'Haven', author: 'Ida Lund', status: 'read', finished: '2026-02-01' }
const fyret: StoredBook = { id: 'b', title: 'Fyret', author: 'Otto Falk', status: 'read', finished: '2026-03-01' }

let app: VueWrapper
async function settle() {
  await flushPromises()
  await nextTick()
  await flushPromises()
}
beforeEach(async () => {
  vi.clearAllMocks()
  user.value = anna
  library.all.value = [garden, fyret]
  library.loaded.value = true
  library.error.value = null
  await router.replace('/')
  app = mount(App, { attachTo: document.body, global: { plugins: [router] } })
  await settle()
})
afterEach(async () => {
  toast.clear()
  app.unmount()
  await settle()
})

const button = (name: string) => app.findAll('button').find((one) => one.text() === name)
const press = async (name: string) => {
  const found = button(name)
  if (!found) throw new Error(`There is no button "${name}"`)
  await found.trigger('click')
  await settle()
}
const fieldOf = (label: string) => {
  const id =
    app
      .findAll('label')
      .find((one) => one.text() === label)
      ?.attributes('for') ?? ''
  return app.get<HTMLInputElement>(`[id="${id}"]`)
}
const openBook = async (id: string) => {
  await app.get(`[data-book="${id}"]`).trigger('click')
  await settle()
}
const isFormOpen = () => app.find('.app-dialog').exists()
const messages = () =>
  app
    .findAll('.app-toast')
    .map((one) => one.text())
    .filter(Boolean)

describe('Min bogreol', () => {
  it('is only said to be empty when everything is here, and does not say so about books it cannot show', async () => {
    library.all.value = []
    library.loaded.value = false
    await settle()
    expect(app.text()).toContain('Henter din reol…')
    expect(app.text()).not.toContain('Din første bog')
    expect(button('+ Tilføj bog')).toBeUndefined()
    library.loaded.value = true
    await settle()
    expect(app.text()).toContain('Reolen er tom')
    library.error.value = [{ kind: 'unreadable', collection: 'books', id: 'x' }]
    await settle()
    expect(app.text()).not.toContain('Reolen er tom')
    expect(app.text()).toContain('Én ting på din reol kan ikke vises.')
  })

  it('sends only the heart, whatever else the shelf shows of the book', async () => {
    await app.get('[aria-label="Favorit: Haven"]').trigger('click')
    expect(library.updateBook).toHaveBeenCalledWith('a', { isFavorite: true })
  })

  it('takes a deleted book away, and gives the keyboard to Fortryd and then to the restored book', async () => {
    app.get<HTMLElement>('[data-book="a"]').element.focus()
    await openBook('a')
    await app.get('[aria-label="Slet bogen"]').trigger('click')
    await press('Ja, slet')
    expect(isFormOpen()).toBe(false)
    expect(app.find('[data-book="a"]').exists()).toBe(false)
    expect(messages()).toEqual(['“Haven” er slettet.Fortryd'])
    expect(document.activeElement?.textContent.trim()).toBe('Fortryd')
    await press('Fortryd')
    expect(document.activeElement?.getAttribute('data-book')).toBe('a')
    expect(library.finishDeleting).not.toHaveBeenCalled()
  })

  it('brings back what was written in the form too, when the deletion is undone', async () => {
    await openBook('a')
    await fieldOf('Anmeldelse').setValue('En lang tanke')
    await app.get('[aria-label="Slet bogen"]').trigger('click')
    await press('Ja, slet')
    await press('Fortryd')
    expect(fieldOf('Anmeldelse').element.value).toBe('En lang tanke')
    await press('Gem')
    expect(library.updateBook).toHaveBeenCalledWith('a', { review: 'En lang tanke' })
  })

  it('shows a message in one place only, also when a dialog is open', async () => {
    await openBook('a')
    await fieldOf('Titel').setValue('Noget andet')
    await press('Annullér')
    expect(messages()).toHaveLength(1)
    await openBook('b')
    expect(messages()).toHaveLength(1)
  })
})

describe('what she is writing', () => {
  it('is offered back when the browser goes back, which closes the form and stays on the page', async () => {
    await openBook('a')
    expect(router.currentRoute.value.query).toEqual({ form: 'open' })
    await fieldOf('Anmeldelse').setValue('En lang tanke')
    await router.replace('/')
    await settle()
    expect(isFormOpen()).toBe(false)
    expect(messages()[0]).toContain('Dine rettelser er ikke gemt.')
    await press('Fortryd')
    expect(fieldOf('Anmeldelse').element.value).toBe('En lang tanke')
    expect(router.currentRoute.value.query).toEqual({ form: 'open' })
  })

  it('is offered back for the first of two texts that waited, when the second takes the form', async () => {
    const { keep } = useKeptDrafts()
    const waiting = (book: StoredBook, review: string) => {
      const { values, ...draft } = newDraft(book, '2026-12-30')
      return { uid: 'anna', bookId: book.id, newId: undefined, draft: { ...draft, values: { ...values, review } } }
    }
    keep(waiting(garden, 'Den første tanke'))
    keep(waiting(fyret, 'Den anden tanke'))
    await settle()
    expect(fieldOf('Anmeldelse').element.value).toBe('Den anden tanke')
    await press('Fortryd')
    expect(fieldOf('Anmeldelse').element.value).toBe('Den første tanke')
  })

  it('stays in the form when a list stops, or the books go away', async () => {
    await openBook('a')
    await fieldOf('Anmeldelse').setValue('En lang tanke')
    library.loaded.value = false
    library.all.value = []
    await settle()
    expect(fieldOf('Anmeldelse').element.value).toBe('En lang tanke')
  })

  it('waits for her when she is signed out in another tab, and is never shown to another user', async () => {
    const reload = vi.spyOn(window.location, 'reload').mockImplementation(() => {})
    await openBook('a')
    await fieldOf('Anmeldelse').setValue('En lang tanke')
    user.value = null
    library.all.value = []
    library.loaded.value = false
    await settle()
    expect(router.currentRoute.value.path).toBe('/sign-in')
    expect(app.text()).toContain('Nogen var ved at skrive i en bog her')
    const closing = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(closing)
    expect(closing.defaultPrevented).toBe(true)

    user.value = { uid: 'bo', email: 'bo@example.com' }
    library.loaded.value = true
    await settle()
    expect(router.currentRoute.value.path).toBe('/')
    expect(isFormOpen()).toBe(false)
    expect(app.text()).toContain('Nogen var ved at skrive i en bog her')

    user.value = anna
    library.loaded.value = false
    await settle()
    // Without the stored book the form would not know what is changed.
    expect(isFormOpen()).toBe(false)
    library.all.value = [garden, fyret]
    library.loaded.value = true
    await settle()
    expect(fieldOf('Anmeldelse').element.value).toBe('En lang tanke')
    expect(app.text()).not.toContain('Nogen var ved at skrive')
    await press('Gem')
    expect(library.updateBook).toHaveBeenCalledWith('a', { review: 'En lang tanke' })
    expect(reload).not.toHaveBeenCalled()
  })
})

describe('pages', () => {
  it('ask her to sign in, and an unknown address leads to the shelf', async () => {
    await router.push('/findes/ikke')
    expect(router.currentRoute.value.fullPath).toBe('/')
    user.value = null
    await settle()
    expect(router.currentRoute.value.fullPath).toBe('/sign-in')
    expect(app.findAll('nav')).toHaveLength(0)
    await router.push('/?fra=mail')
    expect(router.currentRoute.value.query.next).toBe('/?fra=mail')
    user.value = anna
    await settle()
    expect(router.currentRoute.value.fullPath).toBe('/?fra=mail')
    expect(document.activeElement?.id).toBe('page-title')
  })
})

describe('signing out with something that is not saved', () => {
  it('makes staying the prominent choice, as the other one loses something', async () => {
    vi.useFakeTimers()
    try {
      library.hasUnsavedChanges.value = true
      await button('Log ud')?.trigger('click')
      await vi.advanceTimersByTimeAsync(10_000)
      expect(button('Bliv her')?.classes()).toContain('primary')
      expect(button('Log ud alligevel')?.classes()).toContain('ghost')
      await button('Bliv her')?.trigger('click')
    } finally {
      library.hasUnsavedChanges.value = false
      vi.useRealTimers()
    }
  })
})
