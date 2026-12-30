// The whole app with an imitation of the database: signing in, the shelf, the form and its dialog together.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { layout as layoutTexts } from '../../src/texts/layout'
import { refused as refusedTexts } from '../../src/texts/refused'
import type { LibraryProblem, RefusedChange } from '../../src/data/library'
import { newDraft } from '../../src/logic/bookForm'
import type { StoredBook } from '../../src/logic/types'
import { afterReading } from './clock'

vi.mock('../../src/data/auth', async () => {
  const { ref } = await import('vue')
  const user = ref<{ uid: string; email: string } | null>(null)
  const signOut = vi.fn(() => {
    user.value = null
    return Promise.resolve()
  })
  const ready = ref(true)
  return { useAuth: () => ({ user, ready, signOut, signIn: vi.fn(), signUp: vi.fn() }) }
})
vi.mock('../../src/data/library', async () => {
  const { computed, ref, shallowRef } = await import('vue')
  const all = ref<StoredBook[]>([])
  const hidden = ref<string[]>([])
  const loaded = ref(true)
  const error = ref<LibraryProblem[] | null>(null)
  const hasUnsavedChanges = ref(false)
  const hasStopped = ref(false)
  const refused = shallowRef<readonly RefusedChange[]>([])
  const { useAuth } = await import('../../src/data/auth')
  const library = {
    all,
    hidden,
    loaded,
    error,
    hasUnsavedChanges,
    hasStopped,
    refused,
    refusedChanges: computed(() => refused.value.filter(({ uid }) => uid === useAuth().user.value?.uid)),
    hasRefusedChanges: computed(() => refused.value.length > 0),
    forgetRefused: (seen: RefusedChange) => {
      refused.value = refused.value.filter((other) => other !== seen)
    },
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
const { useSafeExit } = await import('../../src/composables/useSafeExit')
const { useSortOrder } = await import('../../src/composables/useSortOrder')
const { useToast } = await import('../../src/composables/useToast')

const { user, ready } = useAuth() as unknown as {
  user: { value: { uid: string; email: string } | null }
  ready: { value: boolean }
}
const library = useLibrary() as unknown as {
  all: { value: StoredBook[] }
  hidden: { value: string[] }
  loaded: { value: boolean }
  hasUnsavedChanges: { value: boolean }
  error: { value: LibraryProblem[] | null }
  refused: { value: readonly RefusedChange[] }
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
  library.hidden.value = []
  library.loaded.value = true
  library.error.value = null
  library.refused.value = []
  await router.replace('/')
  app = mount(App, { attachTo: document.body, global: { plugins: [router] } })
  await settle()
})
afterEach(async () => {
  toast.clear()
  app.unmount()
  useKeptDrafts().dropAllOf('anna')
  await settle()
})

const hasButton = (name: string) => app.findAll('button').some((one) => one.text() === name)
function button(name: string) {
  const found = app.findAll('button').find((one) => one.text() === name)
  if (!found) throw new Error(`There is no button "${name}"`)
  return found
}
const press = async (name: string) => {
  afterReading()
  await button(name).trigger('click')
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
const readAloud = () =>
  app
    .findAll('.app-toast[role=status]')
    .map((one) => one.text())
    .join('')
const isAsking = () => {
  const closing = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(closing)
  return closing.defaultPrevented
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
    expect(hasButton('+ Tilføj bog')).toBe(false)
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

  it('gives the keyboard to the saved book when the form was opened by Fortryd', async () => {
    await openBook('a')
    await fieldOf('Anmeldelse').setValue('En lang tanke')
    await press('Annullér')
    ;(document.activeElement as HTMLElement).blur()
    await press('Fortryd')
    await press('Gem')
    expect(document.activeElement?.getAttribute('data-book')).toBe('a')
  })

  it('does not read a message aloud once more when the dialog that showed it is closed', async () => {
    await openBook('a')
    toast.show('Noget gik galt.')
    await settle()
    expect(readAloud()).toBe('Noget gik galt.')
    await press('Annullér')
    expect(messages()).toEqual(['Noget gik galt.'])
    expect(readAloud()).toBe('')
    toast.show('Bogen er opdateret.')
    await settle()
    expect(readAloud()).toBe('Bogen er opdateret.')
  })

  it('does not read it aloud again either when the dialog was opened while it showed', async () => {
    toast.show('Noget gik galt.')
    await settle()
    expect(readAloud()).toBe('Noget gik galt.')
    await openBook('a')
    expect(messages()).toEqual(['Noget gik galt.'])
    expect(readAloud()).toBe('')
    toast.show('Prøv igen.')
    await settle()
    expect(readAloud()).toBe('Prøv igen.')
    await press('Annullér')
    expect(messages()).toEqual(['Prøv igen.'])
    expect(readAloud()).toBe('')
  })

  it('reads a message aloud that comes just when the dialog is closed or opened', async () => {
    await openBook('a')
    await fieldOf('Anmeldelse').setValue('En lang tanke')
    await press('Gem')
    expect(readAloud()).toBe('Bogen er opdateret.')
    toast.show('Prøv igen.')
    await app.get('[data-book="a"]').trigger('click')
    await settle()
    expect(isFormOpen()).toBe(true)
    expect(readAloud()).toBe('Prøv igen.')
  })

  it('gives the page room for the message below its end, and keeps it, so nothing moves', async () => {
    const box = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect')
    box.mockImplementation(function (this: HTMLElement) {
      return new DOMRect(0, this.className === 'box' ? window.innerHeight - 90 : 0, 300, 70)
    })
    const room = () => app.get<HTMLElement>('.page-layout').element.style.paddingBottom
    expect(room()).toBe('')
    toast.show('Bogen er opdateret.')
    await settle()
    expect(room()).toBe('90px')
    toast.clear()
    await settle()
    expect(room()).toBe('90px')
    box.mockRestore()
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

describe('what she has searched for and chosen', () => {
  const search = () => app.get<HTMLInputElement>('input[type=search]')
  const shown = () => app.findAll('main [data-book]').map((one) => one.attributes('data-book'))
  const chosen = () => app.find('.filters [aria-pressed=true]').text()
  const filter = (name: string) =>
    app
      .findAll('.filters button')
      .find((one) => one.text().startsWith(name))
      ?.trigger('click')

  it('is never shown to the next user of the same tab', async () => {
    await search().setValue('min hemmelige søgning')
    expect(shown()).toEqual([])
    user.value = null
    await settle()
    user.value = { uid: 'bo', email: 'bo@example.com' }
    await settle()
    expect(search().element.value).toBe('')
    expect(shown()).toEqual(['b', 'a'])
  })

  it('is gone when she follows the link to the page she is on', async () => {
    const everything = chosen()
    await search().setValue('haven')
    await filter('Vil læse')
    expect(shown()).toEqual([])
    await app.get('nav a').trigger('click')
    await settle()
    expect(search().element.value).toBe('')
    expect(chosen()).toBe(everything)
    expect(shown()).toEqual(['b', 'a'])
  })

  it('is gone when she chooses a year, which shows all of it', async () => {
    library.all.value = [garden, fyret, { ...garden, id: 'c', title: 'Tågen', finished: '2025-01-01' }]
    await settle()
    const everything = chosen().split(/\d/)[0]
    await filter('Læst')
    expect(chosen()).toContain('Læst')
    await press('2025')
    expect(chosen().split(/\d/)[0]).toBe(everything)
    expect(shown()).toEqual(['c'])
  })

  it('is remembered for the order of the books', async () => {
    const order = useSortOrder()
    order.value = 'title'
    await nextTick()
    try {
      expect(useSortOrder().value).toBe('title')
    } finally {
      order.value = 'date'
      await nextTick()
    }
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
    expect(messages()[0]).toContain('Dine rettelser i “Haven” er ikke gemt.')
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

  const write = async (id: string, text: string) => {
    await openBook(id)
    await fieldOf('Anmeldelse').setValue(text)
  }
  const signOutElsewhere = async () => {
    user.value = null
    await settle()
  }
  const signInAgain = async () => {
    user.value = anna
    await settle()
  }

  it('is not offered any more when something newer is saved in the same book', async () => {
    await write('a', 'Den gamle tanke')
    await press('Annullér')
    await write('a', 'Den nye tanke')
    await press('Gem')
    // Otherwise Fortryd would open the old one, and Gem would put it over the new one.
    expect(isAsking()).toBe(false)
    expect(messages()).toEqual(['Bogen er opdateret.'])
    await signOutElsewhere()
    await signInAgain()
    expect(isFormOpen()).toBe(false)
  })

  it('goes with its book when that is deleted, but not before it is too late to take it back', async () => {
    await write('a', 'En lang tanke')
    await press('Annullér')
    await openBook('a')
    await app.get('[aria-label="Slet bogen"]').trigger('click')
    await press('Ja, slet')
    expect(isAsking()).toBe(true)
    // Another message ends the time for taking it back.
    toast.show('Bogen er opdateret.')
    await settle()
    expect(isAsking()).toBe(false)
  })

  it('is asked about before the page is closed, as long as it is only in the message', async () => {
    await write('a', 'En lang tanke')
    await press('Annullér')
    expect(isAsking()).toBe(true)
    toast.clear()
    await settle()
    expect(isAsking()).toBe(false)
  })

  it('waits for her when she is signed out in another tab while it is only in the message', async () => {
    await write('a', 'En lang tanke')
    await press('Annullér')
    await signOutElsewhere()
    expect(messages()).toEqual([])
    expect(app.text()).toContain('Nogen var ved at skrive i en bog her')
    await signInAgain()
    expect(fieldOf('Anmeldelse').element.value).toBe('En lang tanke')
  })

  it('waits for her too when she signs out herself', async () => {
    const assign = vi.spyOn(window.location, 'assign').mockImplementation(() => {})
    await write('a', 'En lang tanke')
    await press('Annullér')
    await press('Log ud')
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/sign-in'))
    await settle()
    expect(app.text()).toContain('Nogen var ved at skrive i en bog her')
    expect(assign).not.toHaveBeenCalled()
    await signInAgain()
    expect(fieldOf('Anmeldelse').element.value).toBe('En lang tanke')
  })

  it('is asked about before the page is loaded again, and is in the form when she stays', async () => {
    library.error.value = [{ kind: 'not-loaded', collection: 'books', isWaiting: false }]
    await write('a', 'En lang tanke')
    await press('Annullér')
    await press('Genindlæs siden')
    await vi.waitFor(() => expect(hasButton('Bliv her')).toBe(true))
    await press('Bliv her')
    expect(fieldOf('Anmeldelse').element.value).toBe('En lang tanke')
  })

  it('comes back with a book she had deleted, when she is signed out before that is over', async () => {
    await write('a', 'En lang tanke')
    await app.get('[aria-label="Slet bogen"]').trigger('click')
    await press('Ja, slet')
    expect(isAsking()).toBe(true)
    await signOutElsewhere()
    // The deletion never came through.
    library.hidden.value = []
    await signInAgain()
    expect(fieldOf('Anmeldelse').element.value).toBe('En lang tanke')
  })

  it('goes with a book that is deleted for good', async () => {
    await write('a', 'En lang tanke')
    await app.get('[aria-label="Slet bogen"]').trigger('click')
    await press('Ja, slet')
    toast.clear()
    await settle()
    expect(isAsking()).toBe(false)
  })

  it('can be reached for both books when she has left two', async () => {
    await write('a', 'Den første tanke')
    await press('Annullér')
    await write('b', 'Den anden tanke')
    await press('Annullér')
    expect(messages()[0]).toContain('“Fyret”')
    await press('Fortryd')
    expect(fieldOf('Anmeldelse').element.value).toBe('Den anden tanke')
    expect(messages()[0]).toContain('“Haven”')
    await press('Fortryd')
    expect(fieldOf('Anmeldelse').element.value).toBe('Den første tanke')
    expect(messages()[0]).toContain('“Fyret”')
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
  beforeEach(() => vi.stubGlobal('fetch', () => Promise.resolve(new Response())))
  afterEach(() => vi.unstubAllGlobals())

  it('wait until it is known whether she is signed in', async () => {
    await router.push('/account')
    ready.value = false
    const asked = router.push('/')
    await settle()
    expect(router.currentRoute.value.path).toBe('/account')
    ready.value = true
    await asked
    expect(router.currentRoute.value.path).toBe('/')
  })

  it('take the message of the one before away', async () => {
    toast.show('“Haven” er slettet.')
    await settle()
    expect(messages()).toHaveLength(1)
    user.value = null
    await settle()
    expect(messages()).toEqual([])
  })

  it('ask before they are closed while she is writing, and only then', async () => {
    await openBook('a')
    expect(isAsking()).toBe(false)
    await fieldOf('Anmeldelse').setValue('En lang tanke')
    expect(isAsking()).toBe(true)
  })

  it('have the place for problems before the problems, or a screen reader would not read them', async () => {
    library.error.value = [{ kind: 'not-loaded', collection: 'books', isWaiting: false }]
    user.value = { uid: 'bo', email: 'bo@example.com' }
    await nextTick()
    expect(app.get('.notices').text()).toBe('')
    await settle()
    expect(app.get('.notices').text()).toContain('Genindlæs siden')
  })

  it('load again when she asks for it', async () => {
    const reload = vi.spyOn(window.location, 'reload').mockImplementation(() => {})
    library.error.value = [{ kind: 'not-loaded', collection: 'books', isWaiting: false }]
    await settle()
    await press('Genindlæs siden')
    await vi.waitFor(() => expect(reload).toHaveBeenCalledOnce())
    useSafeExit({ clearMessage: () => {}, hasDraft: () => false }).stay()
  })

  it('tell when something has waited to be saved', async () => {
    vi.useFakeTimers()
    try {
      library.hasUnsavedChanges.value = true
      await vi.advanceTimersByTimeAsync(1000)
      expect(app.text()).not.toContain('Ikke gemt endnu')
      await vi.advanceTimersByTimeAsync(1500)
      expect(app.text()).toContain('Ikke gemt endnu')
    } finally {
      library.hasUnsavedChanges.value = false
      vi.useRealTimers()
    }
  })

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
      await button('Log ud').trigger('click')
      await vi.advanceTimersByTimeAsync(10_000)
      expect(button('Bliv her').classes()).toContain('primary')
      expect(button('Log ud alligevel').classes()).toContain('ghost')
      await button('Bliv her').trigger('click')
    } finally {
      library.hasUnsavedChanges.value = false
      vi.useRealTimers()
    }
  })
})

describe('what the server refused after it was called saved', () => {
  const written = 'En lang tanke'
  const refuse = async (uid = 'anna') => {
    const book = { ...garden, review: written }
    library.refused.value = [{ uid, bookId: 'a', book, changes: { review: written } }]
    await settle()
  }
  const formOf = (name: string) => app.get<HTMLInputElement>(`#book-form [name=${name}]`).element.value

  it('is opened in the form of the book, from any page, and saved again', async () => {
    await refuse()
    await router.push('/account')
    await settle()
    expect(app.get('.notices').text()).toContain(refusedTexts.again('Haven'))
    expect(isAsking()).toBe(true)
    await press(refusedTexts.open)
    expect(router.currentRoute.value.path).toBe('/')
    expect(formOf('review')).toBe(written)
    expect(app.get('.notices').text()).toBe('')
    // It is in the form now, and just as easy to lose.
    expect(isAsking()).toBe(true)
    await press('Gem')
    expect(library.updateBook).toHaveBeenCalledWith('a', { review: written })
    expect(isAsking()).toBe(false)
  })

  it('is opened as a new book when the book is gone, and nothing is saved before she says so', async () => {
    library.all.value = [fyret]
    await refuse()
    expect(app.get('.notices').text()).toContain(refusedTexts.gone('Haven'))
    await press(refusedTexts.open)
    expect([formOf('title'), formOf('author'), formOf('review')]).toEqual(['Haven', 'Ida Lund', written])
    expect(library.addBook).not.toHaveBeenCalled()
    await press('Gem')
    const added = library.addBook.mock.calls[0]?.[0]
    expect(added).toMatchObject({ title: 'Haven', author: 'Ida Lund', review: written })
    expect(added).not.toMatchObject({ id: 'a' })
  })

  it('goes when she does not need it, and the keyboard goes on from the title', async () => {
    await refuse()
    await press(refusedTexts.letGo)
    expect(app.get('.notices').text()).toBe('')
    expect(isAsking()).toBe(false)
    expect(document.activeElement?.id).toBe('page-title')
  })

  it('waits in the tab when she signs out, and is never shown to another user', async () => {
    const assign = vi.spyOn(window.location, 'assign').mockImplementation(() => {})
    // Without a connection the page is never loaded again, and then this would show nothing.
    vi.stubGlobal('fetch', () => Promise.resolve(new Response()))
    await refuse()
    await press('Log ud')
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/sign-in'))
    await settle()
    expect(assign).not.toHaveBeenCalled()
    expect(app.text()).toContain(layoutTexts.draftWaiting)
    user.value = { uid: 'bo', email: 'bo@example.com' }
    await settle()
    expect(app.text()).toContain(layoutTexts.draftWaiting)
    expect(hasButton(refusedTexts.open)).toBe(false)
    expect(app.get('.notices').text()).not.toContain('Haven')
    expect(isAsking()).toBe(true)
    user.value = anna
    await settle()
    expect(app.get('.notices').text()).toContain(refusedTexts.again('Haven'))
  })
})
