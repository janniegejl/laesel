// The whole app with an imitation of the database: signing in, the shelf, the form and its dialog together.
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { newDraft } from '../../src/logic/bookForm'
import type { StoredBook } from '../../src/logic/types'
import { account } from '../../src/texts/account'
import { auth } from '../../src/texts/auth'
import { bookForm } from '../../src/texts/bookForm'
import { common } from '../../src/texts/common'
import { bookshelf as texts } from '../../src/texts/bookshelf'
import { libraryProblems } from '../../src/texts/errors'
import { layout } from '../../src/texts/layout'
import { refused as refusedTexts } from '../../src/texts/refused'
import { signIn } from '../../src/texts/signIn'
import { anna, bo, calls as signing, ready, user } from './fakeAuth'
import { calls, hidden, isUnsaved, loaded, problems, refused, startWith, stored } from './fakeLibrary'
import {
  asksBeforeClosing,
  booksOn,
  coverOf,
  fill,
  filterBy,
  get,
  giveHeart,
  has,
  isChosen,
  keyboard,
  messagesOn,
  openBook,
  placesRead,
  press,
  pressBeside,
  putToastAt,
  readAloudOn,
  roomBelow,
  settle,
  submit,
  tick,
  valueOf,
  namesOf,
} from './user'

vi.mock('../../src/data/auth', () => import('./fakeAuth'))
vi.mock('../../src/data/library', () => import('./fakeLibrary'))

const { default: App } = await import('../../src/App.vue')
const { router } = await import('../../src/router')
const { useKeptDrafts } = await import('../../src/composables/useKeptDrafts')
const { useSafeExit } = await import('../../src/composables/useSafeExit')
const { useSortOrder } = await import('../../src/composables/useSortOrder')
const { useToast } = await import('../../src/composables/useToast')
const toast = useToast()

const garden: StoredBook = { id: 'a', title: 'Haven', author: 'Ida Lund', status: 'read', finished: '2026-02-01' }
const fyret: StoredBook = { id: 'b', title: 'Fyret', author: 'Otto Falk', status: 'read', finished: '2026-03-01' }
const HAVEN = garden.title
const FYRET = fyret.title
const THOUGHT = 'En lang tanke'
const LATER_THOUGHT = 'En anden tanke'
const [FIRST, SECOND] = ['Den ene besked', 'Den anden besked']
/** The title of the page, where the keyboard goes on when what had it is gone. */
const TITLE = texts.menu.bookshelf

let app: VueWrapper
beforeEach(async () => {
  vi.clearAllMocks()
  user.value = anna
  startWith([garden, fyret])
  await router.replace('/')
  app = mount(App, { attachTo: document.body, global: { plugins: [router] } })
  await settle()
})
afterEach(async () => {
  toast.clear()
  app.unmount()
  useKeptDrafts().dropAllOf(anna.uid)
  await settle()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const isFormOpen = () => has(app, 'field', bookForm.title)
const review = () => valueOf(app, bookForm.review)
const deleteOpened = async () => {
  await press(app, bookForm.delete.button)
  await press(app, bookForm.delete.confirm)
}
const write = async (title: string, text: string) => {
  await openBook(app, title)
  await fill(app, bookForm.review, text)
}
/** Then what she wrote is only in the message with Fortryd. */
const writeAndLeave = async (title: string, text: string) => {
  await write(title, text)
  await leaveForm()
}
/** The form leads back to the view of the book, and that leads back to the shelf. */
const leaveForm = async () => {
  await press(app, bookForm.cancel)
  if (has(app, 'button', common.back)) await press(app, common.back)
}
const tell = async (message: string) => {
  toast.show(message)
  await settle()
}
/** In another tab, or here. */
const signInAs = async (someone: typeof anna | null) => {
  user.value = someone
  await settle()
}
const path = () => router.currentRoute.value.path

describe('the shelf with only some of the books', () => {
  it('opens from the name of an author, and leads back to all of them', async () => {
    await press(app, texts.filtered.author('Ida Lund'))
    expect(booksOn(app)).toEqual([HAVEN])
    await press(app, texts.filtered.all)
    expect(booksOn(app)).toContain(FYRET)
  })
})

describe('the view of a read book', () => {
  const view = async () => {
    await coverOf(app, HAVEN).trigger('click')
    await settle()
  }

  it('reads it again, keeping the old reading, and Fortryd puts the book back as it was', async () => {
    await view()
    await press(app, bookForm.readAgain)
    const [again] = stored.value
    expect([again?.status, again?.currentPage, again?.previousReads]).toEqual([
      'reading',
      0,
      [{ started: '', finished: '2026-02-01' }],
    ])
    await press(app, texts.undo)
    const [before] = stored.value
    expect([before?.status, before?.finished, before?.previousReads]).toEqual(['read', '2026-02-01', undefined])
  })

  it('asks before the book is deleted', async () => {
    await view()
    await press(app, bookForm.delete.button)
    expect(booksOn(app)).toContain(HAVEN)
    await press(app, bookForm.delete.confirm)
    expect(booksOn(app)).toEqual([FYRET])
  })

  it('is there again when the form is left', async () => {
    await view()
    await press(app, texts.view.edit)
    expect(isFormOpen()).toBe(true)
    await press(app, bookForm.cancel)
    expect(has(app, 'button', texts.view.edit)).toBe(true)
  })

  it('shows a companion chosen in the form, opens it, and leads back', async () => {
    await view()
    await press(app, texts.view.edit)
    await app.get('input[name=companion]').trigger('focusin')
    await app.get('input[name=companion]').setValue('Fyr')
    await app.get('[role=option]').trigger('click')
    await press(app, bookForm.save)
    expect(calls.updateBook).toHaveBeenCalledWith('a', { companionIds: ['b'] })
    await press(app, texts.book.open(texts.book.by(FYRET, 'Otto Falk')))
    expect(router.currentRoute.value.query.view).toBe('b')
    await press(app, common.back)
    expect(router.currentRoute.value.query.view).toBe('a')
  })

  it('lets her write the page of a book she is reading, and say that she is done with it', async () => {
    stored.value = [{ ...garden, status: 'reading', pages: 300 }]
    await settle()
    await view()
    expect(isFormOpen()).toBe(false)
    await fill(app, bookForm.currentPage, '120')
    await get(app, 'field', bookForm.currentPage).trigger('change')
    await settle()
    expect(calls.updateBook).toHaveBeenLastCalledWith(expect.any(String), { currentPage: 120 })
    await press(app, texts.view.finish)
    // The form is open with the question in front of it.
    expect(has(app, 'button', bookForm.askMore.yes)).toBe(true)
  })
})

describe('the shelf', () => {
  it('is only said to be empty when everything is here, and does not say so about books it cannot show', async () => {
    startWith([])
    loaded.value = false
    await settle()
    expect(app.text()).toContain(texts.loading)
    expect(app.text()).not.toContain(texts.spines.first)
    expect(has(app, 'button', texts.add)).toBe(false)
    loaded.value = true
    await settle()
    expect(app.text()).toContain(texts.empty.title)
    problems.value = [{ kind: 'unreadable', collection: 'books', id: 'x' }]
    await settle()
    expect(app.text()).not.toContain(texts.empty.title)
    expect(app.text()).toContain(libraryProblems.unreadable(1))
  })

  it.each(['read', 'reading'] as const)('sends only the heart of a book with the status %s', async (status) => {
    startWith([{ ...garden, status }])
    await settle()
    await giveHeart(app, HAVEN)
    expect(calls.updateBook).toHaveBeenCalledExactlyOnceWith('a', { isFavorite: true })
    expect(isFormOpen()).toBe(false)
  })

  it('takes a deleted book away, and gives the keyboard to Fortryd and then to the restored book', async () => {
    await openBook(app, HAVEN)
    await deleteOpened()
    expect(isFormOpen()).toBe(false)
    expect(booksOn(app)).toEqual([FYRET])
    expect(messagesOn(app)).toEqual([bookForm.messages.deleted(HAVEN, 0)])
    expect(keyboard()).toBe(texts.undo)
    await press(app, texts.undo)
    expect(document.activeElement).toBe(coverOf(app, HAVEN).element)
    expect(calls.finishDeleting).not.toHaveBeenCalled()
  })

  it('brings back what was written in the form too, when the deletion is undone', async () => {
    await write(HAVEN, THOUGHT)
    await deleteOpened()
    await press(app, texts.undo)
    expect(review()).toBe(THOUGHT)
    await press(app, bookForm.save)
    expect(calls.updateBook).toHaveBeenCalledWith('a', { review: THOUGHT })
  })

  it('gives the keyboard to the saved book when the form was opened by Fortryd', async () => {
    await writeAndLeave(HAVEN, THOUGHT)
    ;(document.activeElement as HTMLElement).blur()
    await press(app, texts.undo)
    await press(app, bookForm.save)
    expect(document.activeElement).toBe(coverOf(app, HAVEN).element)
  })
})

describe('a message', () => {
  it('is not read aloud once more when the dialog that showed it is closed', async () => {
    await openBook(app, HAVEN)
    await tell(FIRST)
    expect(readAloudOn(app)).toEqual([FIRST])
    await press(app, bookForm.cancel)
    expect(messagesOn(app)).toEqual([FIRST])
    expect(readAloudOn(app)).toEqual([])
    await tell(SECOND)
    expect(readAloudOn(app)).toEqual([SECOND])
  })

  it('is not read aloud again either when the dialog was opened while it showed', async () => {
    await tell(FIRST)
    await openBook(app, HAVEN)
    expect(messagesOn(app)).toEqual([FIRST])
    expect(readAloudOn(app)).toEqual([])
    await tell(SECOND)
    expect(readAloudOn(app)).toEqual([SECOND])
  })

  it('never hides the last button of the page, which can be scrolled free of it', async () => {
    const layout = putToastAt(90)
    await tell(FIRST)
    expect(roomBelow(app)).toBeGreaterThanOrEqual(90)
    layout.mockRestore()
  })

  it('is read aloud when it comes just as the dialog is closed or opened', async () => {
    await write(HAVEN, THOUGHT)
    await press(app, bookForm.save)
    expect(readAloudOn(app)).toEqual([bookForm.messages.updated])
    // Saving leads back to the view of the book, and the form is opened again from there.
    toast.show(FIRST)
    await press(app, texts.view.edit)
    expect(isFormOpen()).toBe(true)
    expect(readAloudOn(app)).toEqual([FIRST])
  })
})

describe('what she has searched for and chosen', () => {
  it('is never shown to the next user of the same tab', async () => {
    await fill(app, texts.search.label, 'min hemmelige søgning')
    expect(booksOn(app)).toEqual([])
    await signInAs(null)
    await signInAs(bo)
    expect(valueOf(app, texts.search.label)).toBe('')
    expect(booksOn(app)).toHaveLength(2)
  })

  it('is gone when she follows the link to the page she is on', async () => {
    await fill(app, texts.search.label, HAVEN)
    await filterBy(app, texts.status.want)
    expect(isChosen(app, texts.status.want)).toBe(true)
    expect(booksOn(app)).toEqual([])
    await press(app, texts.menu.bookshelf, 'link')
    expect(valueOf(app, texts.search.label)).toBe('')
    expect(booksOn(app)).toHaveLength(2)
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

describe('a book she is reading', () => {
  const both = [
    { ...garden, status: 'reading' as const, pages: 300, currentPage: 10 },
    { ...fyret, status: 'reading' as const },
  ]
  const isChosenStatus = (status: 'reading' | 'read') =>
    (get(app, 'choice', texts.status[status]).element as HTMLInputElement).checked
  beforeEach(async () => {
    stored.value = both
    await settle()
  })
  const view = async () => {
    await coverOf(app, HAVEN).trigger('click')
    await settle()
  }

  it('is not marked as read because another one was finished before', async () => {
    await view()
    await press(app, texts.view.finish)
    await press(app, bookForm.askMore.yes)
    await leaveForm()
    const { values, ...draft } = newDraft(both[1], '2026-12-30')
    useKeptDrafts().keep({ uid: 'anna', bookId: 'b', newId: undefined, draft: { ...draft, values } })
    await settle()
    expect(isChosenStatus('reading')).toBe(true)
  })

  it('is shown when she is about to add it once more', async () => {
    await press(app, texts.add)
    await fill(app, bookForm.title, HAVEN)
    await press(app, bookForm.help.show)
    expect(isFormOpen()).toBe(false)
    expect(has(app, 'button', texts.view.finish)).toBe(true)
  })

  it('shows the page that was written on another device', async () => {
    await view()
    stored.value = both.map((one) => ({ ...one, currentPage: 150 }))
    await settle()
    expect(valueOf(app, bookForm.currentPage)).toBe('150')
  })
})

describe('what she is writing', () => {
  it('is not closed by a press beside the form, which says so instead', async () => {
    await write(HAVEN, THOUGHT)
    await pressBeside(app)
    expect(review()).toBe(THOUGHT)
    expect(app.text()).toContain(common.unsaved)
    await press(app, common.back)
    expect(isFormOpen()).toBe(false)
  })

  it('is not there in a form she has only looked at, which a press beside closes', async () => {
    await openBook(app, HAVEN)
    await pressBeside(app)
    expect(isFormOpen()).toBe(false)
  })

  it('is offered back when the browser goes back, which closes the form and stays on the page', async () => {
    await write(HAVEN, THOUGHT)
    await router.replace('/')
    await settle()
    expect(isFormOpen()).toBe(false)
    expect(messagesOn(app)).toEqual([bookForm.messages.unsaved(HAVEN)])
    await press(app, texts.undo)
    expect(review()).toBe(THOUGHT)
  })

  it('is offered back for the first of two texts that waited, when the second takes the form', async () => {
    const { keep } = useKeptDrafts()
    const waiting = (book: StoredBook, text: string) => {
      const { values, ...draft } = newDraft(book, '2026-12-30')
      return {
        uid: 'anna',
        bookId: book.id,
        newId: undefined,
        draft: { ...draft, values: { ...values, review: text } },
      }
    }
    keep(waiting(garden, THOUGHT))
    keep(waiting(fyret, LATER_THOUGHT))
    await settle()
    expect(review()).toBe(LATER_THOUGHT)
    await press(app, texts.undo)
    expect(review()).toBe(THOUGHT)
  })

  it('is not offered any more when something newer is saved in the same book', async () => {
    await writeAndLeave(HAVEN, THOUGHT)
    await write(HAVEN, LATER_THOUGHT)
    await press(app, bookForm.save)
    // Otherwise Fortryd would open the old one, and Gem would put it over the new one.
    expect(asksBeforeClosing()).toBe(false)
    expect(messagesOn(app)).toEqual([bookForm.messages.updated])
    await signInAs(null)
    await signInAs(anna)
    expect(isFormOpen()).toBe(false)
  })

  it('goes with its book when that is deleted, but not before it is too late to take it back', async () => {
    await writeAndLeave(HAVEN, THOUGHT)
    await openBook(app, HAVEN)
    await deleteOpened()
    expect(asksBeforeClosing()).toBe(true)
    // Another message ends the time for taking it back.
    await tell(FIRST)
    expect(asksBeforeClosing()).toBe(false)
  })

  it('is asked about before the page is closed, in the form and as long as it is in the message', async () => {
    await openBook(app, HAVEN)
    expect(asksBeforeClosing()).toBe(false)
    await fill(app, bookForm.review, THOUGHT)
    expect(asksBeforeClosing()).toBe(true)
    await press(app, bookForm.cancel)
    expect(asksBeforeClosing()).toBe(true)
    toast.clear()
    await settle()
    expect(asksBeforeClosing()).toBe(false)
  })

  it('waits for her when she is signed out in another tab while it is only in the message', async () => {
    await writeAndLeave(HAVEN, THOUGHT)
    await signInAs(null)
    expect(messagesOn(app)).toEqual([])
    expect(app.text()).toContain(layout.draftWaiting)
    await signInAs(anna)
    expect(review()).toBe(THOUGHT)
  })

  it('waits for her too when she signs out herself', async () => {
    const assign = vi.spyOn(window.location, 'assign').mockImplementation(() => {})
    await writeAndLeave(HAVEN, THOUGHT)
    await press(app, auth.signOut)
    await vi.waitFor(() => expect(path()).toBe('/sign-in'))
    await settle()
    expect(app.text()).toContain(layout.draftWaiting)
    expect(assign).not.toHaveBeenCalled()
    await signInAs(anna)
    expect(review()).toBe(THOUGHT)
  })

  it('is asked about before the page is loaded again, and is in the form when she stays', async () => {
    problems.value = [{ kind: 'not-loaded', collection: 'books', isWaiting: false }]
    await writeAndLeave(HAVEN, THOUGHT)
    await press(app, layout.loadAgain)
    await vi.waitFor(() => expect(has(app, 'button', layout.leaving.stay)).toBe(true))
    await press(app, layout.leaving.stay)
    expect(review()).toBe(THOUGHT)
  })

  it('comes back with a book she had deleted, when she is signed out before that is over', async () => {
    await write(HAVEN, THOUGHT)
    await deleteOpened()
    expect(asksBeforeClosing()).toBe(true)
    await signInAs(null)
    // The deletion never came through.
    hidden.value = []
    await signInAs(anna)
    expect(review()).toBe(THOUGHT)
  })

  it('goes with a book that is deleted for good', async () => {
    await write(HAVEN, THOUGHT)
    await deleteOpened()
    toast.clear()
    await settle()
    expect(asksBeforeClosing()).toBe(false)
  })

  it('can be reached for both books when she has left two', async () => {
    await writeAndLeave(HAVEN, THOUGHT)
    await writeAndLeave(FYRET, LATER_THOUGHT)
    expect(messagesOn(app)).toEqual([bookForm.messages.unsaved(FYRET)])
    await press(app, texts.undo)
    expect(review()).toBe(LATER_THOUGHT)
    expect(messagesOn(app)).toEqual([bookForm.messages.unsaved(HAVEN)])
    await press(app, texts.undo)
    expect(review()).toBe(THOUGHT)
    expect(messagesOn(app)).toEqual([bookForm.messages.unsaved(FYRET)])
  })

  it('stays in the form when a list stops, or the books go away', async () => {
    await write(HAVEN, THOUGHT)
    loaded.value = false
    stored.value = []
    await settle()
    expect(review()).toBe(THOUGHT)
  })

  it('waits for her when she is signed out in another tab, and is never shown to another user', async () => {
    const reload = vi.spyOn(window.location, 'reload').mockImplementation(() => {})
    await write(HAVEN, THOUGHT)
    stored.value = []
    loaded.value = false
    await signInAs(null)
    expect(path()).toBe('/sign-in')
    expect(app.text()).toContain(layout.draftWaiting)
    expect(asksBeforeClosing()).toBe(true)

    loaded.value = true
    await signInAs(bo)
    expect(path()).toBe('/')
    expect(isFormOpen()).toBe(false)
    expect(app.text()).toContain(layout.draftWaiting)

    loaded.value = false
    await signInAs(anna)
    // Without the stored book the form would not know what is changed.
    expect(isFormOpen()).toBe(false)
    stored.value = [garden, fyret]
    loaded.value = true
    await settle()
    expect(review()).toBe(THOUGHT)
    expect(app.text()).not.toContain(layout.draftWaiting)
    await press(app, bookForm.save)
    expect(calls.updateBook).toHaveBeenCalledWith('a', { review: THOUGHT })
    expect(reload).not.toHaveBeenCalled()
  })
})

describe('pages', () => {
  beforeEach(() => vi.stubGlobal('fetch', () => Promise.resolve(new Response())))

  it('wait until it is known whether she is signed in', async () => {
    await router.push('/account')
    ready.value = false
    const asked = router.push('/')
    await settle()
    expect(path()).toBe('/account')
    ready.value = true
    await asked
    expect(path()).toBe('/')
  })

  it('start at the top with the keyboard on the title, but do not move when the form is opened', async () => {
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    await openBook(app, HAVEN)
    await leaveForm()
    expect(scroll).not.toHaveBeenCalled()
    await press(app, account.link, 'link')
    expect(path()).toBe('/account')
    expect(scroll).toHaveBeenCalledWith({ top: 0 })
    expect(keyboard()).toBe(account.title)
  })

  it('take the message of the one before away', async () => {
    await tell(FIRST)
    await signInAs(null)
    expect(messagesOn(app)).toEqual([])
  })

  it('have the place for problems before the problems, or a screen reader would not read them', async () => {
    problems.value = [{ kind: 'not-loaded', collection: 'books', isWaiting: false }]
    user.value = bo
    await nextTick()
    const before = placesRead(app)
    const told = libraryProblems['not-loaded']
    expect(app.text()).not.toContain(told)
    await settle()
    expect(before.some((place) => place.isConnected && place.textContent.includes(told))).toBe(true)
  })

  it('load again when she asks for it', async () => {
    const reload = vi.spyOn(window.location, 'reload').mockImplementation(() => {})
    problems.value = [{ kind: 'not-loaded', collection: 'books', isWaiting: false }]
    await settle()
    await press(app, layout.loadAgain)
    await vi.waitFor(() => expect(reload).toHaveBeenCalledOnce())
    useSafeExit({ clearMessage: () => {}, hasDraft: () => false }).stay()
  })

  it('ask her to sign in, and an unknown address leads to the shelf', async () => {
    await router.push('/findes/ikke')
    expect(router.currentRoute.value.fullPath).toBe('/')
    await signInAs(null)
    expect(router.currentRoute.value.fullPath).toBe('/sign-in')
    expect(has(app, 'link', texts.menu.bookshelf)).toBe(false)
    expect(keyboard()).toBe(signIn.title['sign-in'])
    await router.push('/?fra=mail')
    expect(router.currentRoute.value.query.next).toBe('/?fra=mail')
    await signInAs(anna)
    expect(router.currentRoute.value.fullPath).toBe('/?fra=mail')
    expect(keyboard()).toBe(TITLE)
  })
})

describe('something that is not saved', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    isUnsaved.value = true
  })
  afterEach(() => {
    vi.useRealTimers()
  })
  const click = (name: string) => get(app, 'button', name).trigger('click')

  it('is told about when it has waited', async () => {
    await vi.advanceTimersByTimeAsync(1000)
    expect(app.text()).not.toContain(layout.notSaved)
    await vi.advanceTimersByTimeAsync(1500)
    expect(app.text()).toContain(layout.notSaved)
  })

  it('is asked about before she signs out, and is only left behind when she says so', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('offline')))
    const signOut = async () => {
      await click(auth.signOut)
      await vi.advanceTimersByTimeAsync(10_000)
      expect(app.text()).toContain(layout.leaving.message['sign-out'])
    }
    await signOut()
    await click(layout.leaving.stay)
    expect(signing.signOut).not.toHaveBeenCalled()
    await signOut()
    await click(layout.leaving.confirm['sign-out'])
    await vi.advanceTimersByTimeAsync(5000)
    expect(signing.signOut).toHaveBeenCalledOnce()
  })
})

describe('what the server refused after it was called saved', () => {
  const refuse = async () => {
    const book = { ...garden, review: THOUGHT }
    refused.value = [{ uid: anna.uid, bookId: 'a', book, changes: { review: THOUGHT } }]
    await settle()
  }

  it('is opened in the form of the book, from any page, and saved again', async () => {
    await refuse()
    await router.push('/account')
    await settle()
    expect(app.text()).toContain(refusedTexts.again(HAVEN))
    expect(asksBeforeClosing()).toBe(true)
    await press(app, refusedTexts.open)
    expect(path()).toBe('/')
    expect(review()).toBe(THOUGHT)
    expect(app.text()).not.toContain(refusedTexts.again(HAVEN))
    // It is in the form now, and just as easy to lose.
    expect(asksBeforeClosing()).toBe(true)
    await press(app, bookForm.save)
    expect(calls.updateBook).toHaveBeenCalledWith('a', { review: THOUGHT })
    expect(asksBeforeClosing()).toBe(false)
  })

  it('is opened as a new book when the book is gone, and nothing is saved before she says so', async () => {
    stored.value = [fyret]
    await refuse()
    expect(app.text()).toContain(refusedTexts.gone(HAVEN))
    await press(app, refusedTexts.open)
    expect(review()).toBe(THOUGHT)
    expect(calls.addBook).not.toHaveBeenCalled()
    await press(app, bookForm.save)
    await press(app, bookForm.askMore.no)
    const added = calls.addBook.mock.calls[0]?.[0]
    expect(added).toMatchObject({ title: HAVEN, author: garden.author, review: THOUGHT })
    expect(added).not.toMatchObject({ id: 'a' })
  })

  it('goes when she does not need it, and the keyboard goes on from the title', async () => {
    await refuse()
    await press(app, refusedTexts.letGo)
    expect(app.text()).not.toContain(refusedTexts.again(HAVEN))
    expect(asksBeforeClosing()).toBe(false)
    expect(keyboard()).toBe(TITLE)
  })

  it('waits in the tab when she signs out, and is never shown to another user', async () => {
    const assign = vi.spyOn(window.location, 'assign').mockImplementation(() => {})
    // Without a connection the page is never loaded again, and then this would show nothing.
    vi.stubGlobal('fetch', () => Promise.resolve(new Response()))
    await refuse()
    await press(app, auth.signOut)
    await vi.waitFor(() => expect(path()).toBe('/sign-in'))
    await settle()
    expect(assign).not.toHaveBeenCalled()
    expect(app.text()).toContain(layout.draftWaiting)
    await signInAs(bo)
    expect(app.text()).toContain(layout.draftWaiting)
    expect(has(app, 'button', refusedTexts.open)).toBe(false)
    expect(app.text()).not.toContain(refusedTexts.again(HAVEN))
    expect(asksBeforeClosing()).toBe(true)
    await signInAs(anna)
    expect(app.text()).toContain(refusedTexts.again(HAVEN))
  })
})

describe('a book she finishes', () => {
  const celebration = texts.highFive('Åen')
  const saidDone = () => placesRead(app).some((place) => place.textContent === celebration)

  beforeEach(async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
    startWith([garden, { id: 'c', title: 'Åen', status: 'reading' }])
    await settle()
  })

  it('gets a high five, which a key stops', async () => {
    await openBook(app, 'Åen')
    await tick(app, texts.status.read)
    await submit(app)
    expect(saidDone()).toBe(true)

    dispatchEvent(new KeyboardEvent('keydown'))
    await settle()
    expect(saidDone()).toBe(false)
  })

  it('comes up on the shelf at the top when the high five is over', async () => {
    // A spine is read aloud with its title and who wrote it, and this book has nobody.
    const onSpineShelf = () => namesOf(app, 'button').includes(`${texts.book.by('Åen', '')}, ${texts.status.read}`)
    await openBook(app, 'Åen')
    await tick(app, texts.status.read)
    await submit(app)
    expect(onSpineShelf()).toBe(false)

    dispatchEvent(new KeyboardEvent('keydown'))
    await settle()
    expect(onSpineShelf()).toBe(true)
  })

  it('gets none when something else is changed', async () => {
    await openBook(app, 'Åen')
    await fill(app, bookForm.review, THOUGHT)
    await submit(app)
    expect(saidDone()).toBe(false)
  })
})
