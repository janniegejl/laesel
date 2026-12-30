// The page in the whole app, with an imitation of what moves copies and deletes the account.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import type { ImportPlan, ImportResult } from '../../src/data/copy'
import { interruptedDeletionOf } from '../../src/data/interruptedDeletions'
import { AppError } from '../../src/logic/appError'
import { newDraft } from '../../src/logic/bookForm'
import { account as texts } from '../../src/texts/account'
import { copy } from '../../src/texts/copy'
import { auth as signInTexts } from '../../src/texts/auth'
import { errors } from '../../src/texts/errors'
import { afterReading } from './clock'

const { data } = vi.hoisted(() => ({
  data: {
    planImport: vi.fn<(...given: unknown[]) => Promise<unknown>>(),
    runImport: vi.fn<(...given: unknown[]) => Promise<unknown>>(),
    exportCopy: vi.fn<(...given: unknown[]) => Promise<unknown>>(),
    deleteAccount: vi.fn<(...given: unknown[]) => Promise<unknown>>(),
    signInMethods: vi.fn(),
  },
}))
// With the lock they really have, as the pages follow it.
vi.mock('../../src/data/copy', async () => {
  const { runAlone } = await import('../../src/data/running')
  return {
    planImport: (text: string) => runAlone('import', () => data.planImport(text)),
    runImport: (...given: unknown[]) => runAlone('import', () => data.runImport(...given)),
    exportCopy: () => runAlone('export', () => data.exportCopy()),
  }
})
vi.mock('../../src/data/account', async () => {
  const { runAlone } = await import('../../src/data/running')
  return {
    signInMethods: data.signInMethods,
    deleteAccount: (credentials: unknown) =>
      runAlone('deletion', async () => (await data.deleteAccount(credentials)) ?? { staysAtApple: false }),
  }
})
vi.mock('../../src/data/auth', async () => {
  const { ref } = await import('vue')
  const user = ref<{ uid: string; email: string } | null>(null)
  return { useAuth: () => ({ user, ready: ref(true) }) }
})
vi.mock('../../src/data/library', async () => {
  const { ref } = await import('vue')
  const library = {
    books: ref([]),
    dogEars: ref([]),
    loaded: ref(true),
    error: ref(null),
    hasUnsavedChanges: ref(false),
    refusedChanges: ref([]),
    hasRefusedChanges: ref(false),
  }
  return { useLibrary: () => library }
})

const { default: App } = await import('../../src/App.vue')
const { router } = await import('../../src/router')
const { useAuth } = await import('../../src/data/auth')
const { useKeptDrafts } = await import('../../src/composables/useKeptDrafts')
const { useToast } = await import('../../src/composables/useToast')
const { user } = useAuth() as unknown as { user: { value: { uid: string; email: string } | null } }

const anna = { uid: 'anna', email: 'anna@example.com' }
const plan: ImportPlan = {
  uid: 'anna',
  savedOn: '2026-12-01',
  newBooks: [{ id: 'a', title: 'Haven', status: 'read' }],
  newDogEars: [],
  skipped: 4,
  differing: [{ kind: 'book', id: 'd', title: 'Fyret' }],
  importsGoals: true,
  goals: { currentGoal: 20 },
  unknownParts: '{}',
  leftOut: ['unknownParts'],
  rejected: Array.from({ length: 200 }, (_, index) => ({
    kind: 'book',
    id: `r${index}`,
    title: `Bog ${index}`,
    reason: 'unknown-status',
  })),
  setAside: [{ id: 'a', title: 'Haven', field: 'rating' }],
}
const nothingNew: ImportPlan = {
  ...plan,
  newBooks: [],
  differing: [],
  importsGoals: false,
  goals: null,
  unknownParts: null,
  leftOut: [],
  rejected: [],
  setAside: [],
}
const result: ImportResult = { saved: 2, refused: [], alreadyThere: [] }

let app: VueWrapper
async function settle() {
  await flushPromises()
  await nextTick()
  await flushPromises()
}
const uses = (methods: string[]) => data.signInMethods.mockReturnValue(methods)
async function open() {
  await router.push('/account')
  app = mount(App, { attachTo: document.body, global: { plugins: [router] } })
  await settle()
}
beforeEach(() => {
  vi.resetAllMocks()
  localStorage.clear()
  interruptedDeletionOf('anna').forget()
  user.value = anna
  uses(['password'])
  data.planImport.mockResolvedValue(plan)
  data.runImport.mockResolvedValue(result)
})
afterEach(async () => {
  app.unmount()
  await router.push('/components')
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
async function choose() {
  const input = app.get<HTMLInputElement>('input[type=file]')
  Object.defineProperty(input.element, 'files', { value: [new File(['en kopi'], 'x.html')], configurable: true })
  await input.trigger('change')
  await settle()
}
const isLocked = () => app.get('.page').attributes('inert') !== undefined

describe('putting a copy in', () => {
  it('shows everything about the file, and saves nothing before she says yes', async () => {
    await open()
    await choose()
    const shown = app.text()
    for (const text of [
      texts.copy.askTitle,
      'Den er fra 1. dec 2026.',
      copy.records(1, 0),
      copy.skipped(4),
      copy.importsGoals,
      copy.importsUnknownParts,
      copy.leftOut.unknownParts,
      copy.differingHelp,
      '“Fyret” (d)',
      copy.rejectedHelp,
      copy.setAsideHelp,
      // 200 rejected, one that differs and one of another kind.
      '202 ting i kopien kommer ikke med.',
    ]) {
      expect(shown).toContain(text)
    }
    expect(data.runImport).not.toHaveBeenCalled()
    await press(texts.copy.cancel)
    expect(data.runImport).not.toHaveBeenCalled()
    expect(app.text()).not.toContain(texts.copy.askTitle)
  })

  it('shows the first of 200 rows, and all of them when she asks', async () => {
    await open()
    await choose()
    const rows = () => app.findAll('li').filter((row) => row.text().includes('Læsel kender ikke dens status')).length
    expect(rows()).toBeLessThan(20)
    await press(texts.showAll(200))
    expect(rows()).toBe(200)
  })

  it('counts what does not come along, and not the rows that stand for more', async () => {
    const twice = [...plan.rejected, ...plan.rejected.slice(0, 100)]
    data.planImport.mockResolvedValue({ ...nothingNew, newBooks: plan.newBooks, rejected: twice })
    await open()
    await choose()
    expect(app.text()).toContain('300 ting i kopien kommer ikke med.')
    expect(hasButton(texts.showAll(300))).toBe(true)
  })

  it('gives the keyboard to what is in the copy, and to the button when it is closed', async () => {
    await open()
    await choose()
    expect(document.activeElement?.textContent).toBe(texts.copy.askTitle)
    await press(texts.copy.cancel)
    expect(document.activeElement?.textContent.trim()).toBe(texts.copy.load)
  })

  it('can read the same file once more', async () => {
    await open()
    const emptied = vi.fn()
    Object.defineProperty(app.get('input[type=file]').element, 'value', { set: emptied, configurable: true })
    await choose()
    // A browser tells nothing when the same file is chosen, unless the field is empty.
    expect(emptied).toHaveBeenCalledWith('')
  })

  it('has nothing to say yes to when nothing is new', async () => {
    data.planImport.mockResolvedValue(nothingNew)
    await open()
    await choose()
    expect(app.text()).toContain(texts.copy.allThere)
    expect(hasButton(texts.copy.confirm)).toBe(false)

    data.planImport.mockResolvedValue({ ...nothingNew, rejected: plan.rejected })
    await choose()
    expect(app.text()).not.toContain(texts.copy.allThere)
    expect(app.text()).toContain(texts.copy.nothingNew)
    expect(hasButton(texts.copy.confirm)).toBe(false)
  })

  it('locks the page while it saves, and then shows what did not come along', async () => {
    let finish: (value: ImportResult) => void = () => {}
    data.runImport.mockImplementation((_, onProgress) => {
      ;(onProgress as (progress: object) => void)({ done: 200, total: 1000 })
      return new Promise((done) => {
        finish = done
      })
    })
    await open()
    await choose()
    await press(texts.copy.confirm)
    expect(isLocked()).toBe(true)
    expect(app.get('.waiting').text()).toContain(copy.progress(200, 1000))
    const closing = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(closing)
    expect(closing.defaultPrevented).toBe(true)
    await router.push('/')
    expect(router.currentRoute.value.path).toBe('/account')

    finish({
      saved: 1,
      refused: [{ kind: 'book', id: 'n', title: 'Nej' }],
      alreadyThere: [{ kind: 'dogEar', id: 'k', title: 'Kom før' }],
    })
    await settle()
    expect(isLocked()).toBe(false)
    const shown = app.text()
    expect(shown).toContain('“Nej” (n)')
    expect(shown).toContain('Æseløret “Kom før” (k)')
    // What the plan left out is still only in the file.
    expect(shown).toContain(copy.rejectedHelp)
    expect(shown).toContain(copy.differingHelp)
    expect(shown).toContain('1 ting blev gemt.')
    expect(shown).toContain(texts.copy.keepFile)
    expect(shown).toContain(texts.copy.partlyTitle)
    await router.push('/')
    expect(router.currentRoute.value.path).toBe('/')
  })

  it('says what was saved and what was there when it looked, and never that everything is back', async () => {
    data.planImport.mockResolvedValue({ ...nothingNew, newBooks: plan.newBooks })
    await open()
    await choose()
    await press(texts.copy.confirm)
    expect(app.get('.copy-report').text()).toBe(
      'Kopien er lagt ind' +
        '2 ting blev gemt.' +
        '4 ting fra kopien stod her allerede, da vi så efter. De blev ikke rørt.' +
        texts.copy.close,
    )
  })

  it.each([
    ['refused', { ...result, refused: [{ kind: 'book', id: 'n', title: 'Nej' }] }],
    ['there from another place', { ...result, alreadyThere: [{ kind: 'book', id: 'n', title: 'Nej' }] }],
  ])('says that not all came along when the only thing wrong is one that was %s', async (_, one) => {
    data.planImport.mockResolvedValue({ ...nothingNew, newBooks: plan.newBooks })
    data.runImport.mockResolvedValue(one)
    await open()
    await choose()
    await press(texts.copy.confirm)
    expect(app.text()).toContain(texts.copy.partlyTitle)
    expect(app.text()).toContain(texts.copy.keepFile)
    expect(app.text()).toContain('“Nej” (n)')
  })

  it('lets go of the page when she is signed out in another tab meanwhile, and tells her when she is back', async () => {
    let stop: (error: AppError) => void = () => {}
    data.runImport.mockReturnValue(
      new Promise((_, reject) => {
        stop = reject
      }),
    )
    await open()
    await choose()
    await press(texts.copy.confirm)
    user.value = null
    await settle()
    expect(router.currentRoute.value.path).toBe('/sign-in')
    expect(isLocked()).toBe(false)
    stop(new AppError('signed-out'))
    await settle()
    user.value = anna
    await settle()
    expect(router.currentRoute.value.path).toBe('/account')
    expect(app.text()).toContain('Kopien fra 1. dec 2026 kom måske ikke helt ind.')
  })

  it('reminds her of a copy that is half in beside other messages, until she says that it is all right', async () => {
    data.runImport.mockRejectedValue(new AppError('import-interrupted'))
    await open()
    await choose()
    await press(texts.copy.confirm)
    const reminder = 'Kopien fra 1. dec 2026 kom måske ikke helt ind.'
    expect(app.text()).toContain(reminder)
    data.planImport.mockRejectedValueOnce(new AppError('not-a-copy'))
    await choose()
    expect(app.text()).toContain(errors['not-a-copy'])
    expect(app.text()).toContain(reminder)
    await choose()
    await press(texts.copy.cancel)
    // As when the page is loaded again.
    app.unmount()
    await open()
    expect(app.text()).toContain(reminder)
    await press(texts.copy.letBe)
    expect(app.text()).not.toContain(reminder)
    expect(document.activeElement?.textContent.trim()).toBe(texts.copy.load)
    app.unmount()
    await open()
    expect(app.text()).not.toContain(reminder)
  })
})

describe('taking a copy out', () => {
  it('gives the file to the browser, and says only that', async () => {
    data.exportCopy.mockResolvedValue({ filename: 'Mine-boeger.html', html: '<p>', unreadable: 2 })
    const given: string[] = []
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      given.push(this.download, this.protocol)
    })
    await open()
    expect(app.text()).toContain(texts.copy.notSavedYet)
    await press(texts.copy.save)
    click.mockRestore()
    expect(given).toEqual(['Mine-boeger.html', 'blob:'])
    expect(app.text()).toContain(copy.sent('Mine-boeger.html'))
    expect(app.text()).toContain(copy.unreadable(2))
    expect(app.text()).toMatch(/Du lavede sidst en kopi her \d/)
    expect(app.text()).not.toMatch(/er gemt/)
  })

  it('gives the keyboard back to the button when the page can be used again', async () => {
    let finish: (value: object) => void = () => {}
    data.exportCopy.mockReturnValue(
      new Promise((done) => {
        finish = done
      }),
    )
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementationOnce(() => {})
    await open()
    ;(button(texts.copy.save).element as HTMLElement).focus()
    await press(texts.copy.save)
    // A browser does this when the page is locked.
    ;(document.activeElement as HTMLElement).blur()
    finish({ filename: 'x.html', html: '', unreadable: 0 })
    await settle()
    expect(document.activeElement?.textContent.trim()).toBe(texts.copy.save)
  })
})

describe('deleting the account', () => {
  const ask = async () => {
    await press(texts.deletion.start)
    await app.get('input[type=password]').setValue('made-up')
    await app.get('form').trigger('submit')
    await settle()
  }

  it('offers a copy first, and deletes nothing before the last question', async () => {
    await open()
    await press(texts.deletion.start)
    expect(app.findAll('button').filter((one) => one.text() === texts.copy.save)).toHaveLength(2)
    // An empty password is not sent.
    await app.get('form').trigger('submit')
    expect(app.text()).toContain(texts.deletion.missingPassword)
    await app.get('input[type=password]').setValue('made-up')
    await app.get('form').trigger('submit')
    await settle()
    expect(data.deleteAccount).not.toHaveBeenCalled()
    expect(button(texts.deletion.keep).classes()).toContain('primary')
    await press(texts.deletion.keep)
    expect(data.deleteAccount).not.toHaveBeenCalled()
  })

  it('asks her to look in the file before she goes on', async () => {
    await open()
    await press(texts.deletion.start)
    expect(app.text()).toContain('Åbn filen, og se, at dine bøger er i den, før du går videre.')
  })

  it('does not keep the password when she changes her mind', async () => {
    await open()
    await press(texts.deletion.start)
    await app.get('input[type=password]').setValue('made-up')
    await press(texts.deletion.cancel)
    await press(texts.deletion.start)
    expect(app.get<HTMLInputElement>('input[type=password]').element.value).toBe('')
  })

  it('does not keep the password when she says no to the last question', async () => {
    await open()
    await ask()
    await press(texts.deletion.keep)
    expect(app.get<HTMLInputElement>('input[type=password]').element.value).toBe('')
  })

  it('tells on the other pages that a deletion stopped, until she says that she keeps the account', async () => {
    user.value = { uid: 'gry', email: 'gry@example.com' }
    data.deleteAccount.mockRejectedValue(new AppError('deletion-interrupted'))
    await open()
    await ask()
    await press(texts.deletion.confirm)
    const times = () => app.text().split(errors['deletion-interrupted']).length - 1
    // Here it stands where she can try again.
    expect(times()).toBe(1)
    await router.push('/')
    await settle()
    expect(times()).toBe(1)
    await press(texts.deletion.keepAfterAll)
    expect(times()).toBe(0)
    expect(document.activeElement?.id).toBe('page-title')
    await router.push('/account')
    await settle()
    expect(times()).toBe(0)
  })

  it('forgets the day of the copy and the half one when the account is gone, and not before', async () => {
    localStorage.setItem('copy-saved-anna', '2026-12-01')
    localStorage.setItem('copy-half-in-anna', '["2026-12-01"]')
    data.deleteAccount.mockRejectedValueOnce(new AppError('offline')).mockImplementationOnce(() => {
      user.value = null
      return Promise.resolve()
    })
    await open()
    await ask()
    await press(texts.deletion.confirm)
    expect(localStorage).toHaveLength(2)
    await app.get('input[type=password]').setValue('made-up')
    await app.get('form').trigger('submit')
    await press(texts.deletion.confirm)
    expect(localStorage).toHaveLength(0)
  })

  it('gives the keyboard to the title of the page for signing in when it is over', async () => {
    let finish = () => {}
    data.deleteAccount.mockReturnValue(
      new Promise<void>((done) => {
        finish = done
      }),
    )
    await open()
    await ask()
    await press(texts.deletion.confirm)
    user.value = null
    await settle()
    // A page that is locked cannot have it.
    ;(document.activeElement as HTMLElement).blur()
    finish()
    await settle()
    expect(router.currentRoute.value.path).toBe('/sign-in')
    expect(document.activeElement?.id).toBe('page-title')
  })

  it('keeps the place of the keyboard when the button is replaced, and when it is back', async () => {
    await open()
    await press(texts.deletion.start)
    expect(document.activeElement?.textContent).toContain(texts.deletion.copyFirst)
    await press(texts.deletion.cancel)
    expect(document.activeElement?.textContent.trim()).toBe(texts.deletion.start)
  })

  it('tells on the sign-in page that it is done, and asks nobody to come back for a text', async () => {
    const { keep, drafts } = useKeptDrafts()
    data.deleteAccount.mockImplementation(() => {
      user.value = null
      return Promise.resolve()
    })
    await open()
    keep({ uid: 'anna', bookId: undefined, newId: 'x', draft: newDraft(undefined, '2026-12-30') })
    await ask()
    await press(texts.deletion.confirm)
    expect(data.deleteAccount).toHaveBeenCalledWith({ method: 'password', password: 'made-up' })
    expect(drafts.value).toEqual([])
    expect(router.currentRoute.value.fullPath).toBe('/sign-in')
    expect(app.text()).toContain('Din konto og alt i den er slettet.')
    user.value = { uid: 'bo', email: 'bo@example.com' }
    await settle()
    user.value = null
    await settle()
    expect(app.text()).not.toContain('Din konto og alt i den er slettet.')
  })

  it('only says what is known when the last answer was lost, until she closes it', async () => {
    const { keep, drafts } = useKeptDrafts()
    data.deleteAccount.mockImplementation(() => {
      user.value = null
      return Promise.reject(new AppError('sign-in-unknown'))
    })
    await open()
    keep({ uid: 'anna', bookId: undefined, newId: 'x', draft: newDraft(undefined, '2026-12-30') })
    await ask()
    await press(texts.deletion.confirm)
    expect(router.currentRoute.value.fullPath).toBe('/sign-in')
    expect(app.text()).toContain(errors['sign-in-unknown'])
    expect(app.text()).not.toContain(texts.deletion.done)
    expect(isLocked()).toBe(false)
    // The book it belonged to is gone.
    expect(drafts.value).toEqual([])
    await press(texts.deletion.closeEnding)
    expect(app.text()).not.toContain(errors['sign-in-unknown'])
    expect(document.activeElement?.id).toBe('page-title')
  })

  it('tells nobody else about it, when another user is signed in by then', async () => {
    let finish = () => {}
    data.deleteAccount.mockReturnValue(
      new Promise<void>((done) => {
        finish = done
      }),
    )
    await open()
    await ask()
    await press(texts.deletion.confirm)
    user.value = null
    await settle()
    user.value = { uid: 'bo', email: 'bo@example.com' }
    await settle()
    await router.push('/account?fra=mail')
    finish()
    await settle()
    expect(router.currentRoute.value.fullPath).toBe('/account?fra=mail')
    user.value = null
    await settle()
    expect(app.text()).not.toContain(texts.deletion.done)
  })

  it('tells nobody else about it when Firebase signs that user out with the account', async () => {
    let finish = () => {}
    data.deleteAccount.mockReturnValue(
      new Promise<void>((done) => {
        finish = done
      }),
    )
    await open()
    await ask()
    await press(texts.deletion.confirm)
    user.value = null
    await settle()
    user.value = { uid: 'bo', email: 'bo@example.com' }
    await settle()
    user.value = null
    finish()
    await settle()
    expect(router.currentRoute.value.path).toBe('/sign-in')
    expect(app.text()).not.toContain(texts.deletion.done)
  })

  it('keeps the text that is offered in a message when she chooses a copy', async () => {
    const { offer, letGo, drafts, dropAllOf } = useKeptDrafts()
    const text = { uid: 'anna', bookId: undefined, newId: 'x', draft: newDraft(undefined, '2026-12-30') }
    offer(text)
    useToast().show('Dine rettelser er ikke gemt.', { undo: () => {}, whenGone: () => letGo(text) })
    await open()
    await choose()
    expect(drafts.value).toEqual([text])
    dropAllOf('anna')
  })

  it('keeps the text she was writing when the account is still there', async () => {
    const { keep, drafts, dropAllOf } = useKeptDrafts()
    data.deleteAccount.mockRejectedValue(new AppError('wrong-credentials'))
    await open()
    keep({ uid: 'anna', bookId: undefined, newId: 'x', draft: newDraft(undefined, '2026-12-30') })
    await ask()
    await press(texts.deletion.confirm)
    expect(drafts.value).toHaveLength(1)
    dropAllOf('anna')
  })

  it('locks every page until it is over, also when she was signed out and in again meanwhile', async () => {
    const { keep, dropAllOf } = useKeptDrafts()
    let stop: (error: AppError) => void = () => {}
    data.deleteAccount.mockReturnValue(
      new Promise((_, reject) => {
        stop = reject
      }),
    )
    await open()
    await ask()
    await press(texts.deletion.confirm)
    user.value = null
    await settle()
    // Then she comes to the shelf and not to this page.
    await router.push('/')
    keep({ uid: 'anna', bookId: undefined, newId: 'x', draft: newDraft(undefined, '2026-12-30') })
    user.value = anna
    await settle()
    expect(router.currentRoute.value.path).toBe('/')
    expect(isLocked()).toBe(true)
    expect(app.get('.waiting').text()).toBe(texts.deletion.running)
    // The text she was writing waits, as nothing can be saved now.
    expect(app.find('.app-dialog').exists()).toBe(false)
    const closing = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(closing)
    expect(closing.defaultPrevented).toBe(true)
    stop(new AppError('offline'))
    await settle()
    expect(isLocked()).toBe(false)
    expect(app.find('.app-dialog').exists()).toBe(true)
    dropAllOf('anna')
  })

  it('shows a wrong password at the field, which is empty then, and says where to get a new one', async () => {
    data.deleteAccount.mockRejectedValue(new AppError('wrong-credentials'))
    await open()
    await ask()
    await press(texts.deletion.confirm)
    const problem = app.get('.text-field [role=alert]').text()
    expect(problem).toBe(texts.deletion.problems['wrong-credentials'])
    // It is about the password only, and the link is on another page.
    expect(problem).not.toMatch(/e-mail/i)
    expect(problem).toContain(signInTexts.forgotPassword)
    expect(isLocked()).toBe(false)
    expect(app.get<HTMLInputElement>('input[type=password]').element.value).toBe('')
    await app.get('form').trigger('submit')
    expect(app.text()).toContain(texts.deletion.missingPassword)
    await app.get('input[type=password]').setValue('another')
    await app.get('form').trigger('submit')
    await press(texts.deletion.confirm)
    expect(data.deleteAccount).toHaveBeenLastCalledWith({ method: 'password', password: 'another' })
  })

  it('still says that some of it may be gone when the next attempt fails for another reason', async () => {
    data.deleteAccount
      .mockRejectedValueOnce(new AppError('deletion-interrupted'))
      .mockRejectedValueOnce(new AppError('wrong-credentials'))
      .mockImplementationOnce(() => {
        user.value = null
        return Promise.resolve()
      })
    const again = async () => {
      await app.get('input[type=password]').setValue('made-up')
      await app.get('form').trigger('submit')
      await press(texts.deletion.confirm)
    }
    await open()
    await press(texts.deletion.start)
    await again()
    expect(app.text().split(errors['deletion-interrupted'])).toHaveLength(2)
    await again()
    expect(app.text()).toContain(texts.deletion.problems['wrong-credentials'])
    expect(app.text()).toContain(errors['deletion-interrupted'])
    await again()
    expect(app.text()).not.toContain(errors['deletion-interrupted'])
  })

  it.each(['google', 'apple'] as const)(
    'has no field for someone who only uses %s, and opens its window from the last click',
    async (method) => {
      uses([method])
      let stop: (error: AppError) => void = () => {}
      data.deleteAccount.mockReturnValue(
        new Promise((_, reject) => {
          stop = reject
        }),
      )
      await open()
      await press(texts.deletion.start)
      expect(app.find('input[type=password]').exists()).toBe(false)
      await press(signInTexts.continueWith[method])
      expect(data.deleteAccount).not.toHaveBeenCalled()
      afterReading()
      button(texts.deletion.confirm).element.dispatchEvent(new MouseEvent('click', { bubbles: true }))
      expect(data.deleteAccount).toHaveBeenCalledWith({ method })
      await settle()
      expect(isLocked()).toBe(true)
      expect(app.get('.waiting').text()).toBe(texts.deletion.runningWith[method])
      stop(new AppError('popup-closed'))
      await settle()
      expect(app.text()).toContain(texts.deletion.problems['popup-closed'])
    },
  )
  it('offers every way that belongs to the user', async () => {
    uses(['password', 'google', 'apple'])
    await open()
    await press(texts.deletion.start)
    expect(app.find('input[type=password]').exists()).toBe(true)
    expect(Object.values(signInTexts.continueWith).filter(hasButton)).toHaveLength(2)
  })
})
