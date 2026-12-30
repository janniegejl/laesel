// The page in the whole app, with an imitation of what moves copies and deletes the account.
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ImportPlan, ImportResult } from '../../src/data/copy'
import { interruptedDeletionOf } from '../../src/data/interruptedDeletions'
import { AppError } from '../../src/logic/appError'
import { newDraft } from '../../src/logic/bookForm'
import { account as texts } from '../../src/texts/account'
import { copy } from '../../src/texts/copy'
import { auth } from '../../src/texts/auth'
import { bookForm } from '../../src/texts/bookForm'
import { bookshelf } from '../../src/texts/bookshelf'
import { formatDate } from '../../src/logic/dates'
import { errors } from '../../src/texts/errors'
import { signIn } from '../../src/texts/signIn'
import { afterReading } from './clock'
import { anna, bo, user } from './fakeAuth'
import { asksBeforeClosing, errorsOn, fill, get, has, isLocked, keyboard, press, settle, submit, valueOf } from './user'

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
vi.mock('../../src/data/auth', () => import('./fakeAuth'))
vi.mock('../../src/data/library', () => import('./fakeLibrary'))

const { default: App } = await import('../../src/App.vue')
const { router } = await import('../../src/router')
const { useKeptDrafts } = await import('../../src/composables/useKeptDrafts')
const { useToast } = await import('../../src/composables/useToast')

const FILE = 'Mine-boeger.html'
const DAY = '2026-12-01'
const plan: ImportPlan = {
  uid: 'anna',
  savedOn: DAY,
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

async function choose() {
  const input = app.get<HTMLInputElement>('input[type=file]')
  Object.defineProperty(input.element, 'files', { value: [new File(['en kopi'], 'x.html')], configurable: true })
  await input.trigger('change')
  await settle()
}
const path = () => router.currentRoute.value.path

describe('putting a copy in', () => {
  it('tells what comes and what does not, and saves nothing before she says yes', async () => {
    await open()
    await choose()
    const told = [
      copy.records(1, 0),
      // 200 rejected, one that differs and one of another kind.
      texts.copy.notAlong(202),
      copy.leftOut.unknownParts,
      ...copy.recordRows(plan.differing),
      ...copy.setAsideRows(plan.setAside),
    ]
    for (const text of told) expect(app.text()).toContain(text)
    await press(app, texts.copy.cancel)
    expect(data.runImport).not.toHaveBeenCalled()
    expect(has(app, 'heading', texts.copy.askTitle)).toBe(false)
  })

  it('shows the first of 200 rows, and all of them when she asks', async () => {
    await open()
    await choose()
    const isLastShown = () => copy.rejectedRows(plan.rejected.slice(-1)).every((row) => app.text().includes(row))
    expect(isLastShown()).toBe(false)
    await press(app, texts.showAll(200))
    expect(isLastShown()).toBe(true)
  })

  it('counts what does not come along, and not the rows that stand for more', async () => {
    const twice = [...plan.rejected, ...plan.rejected.slice(0, 100)]
    data.planImport.mockResolvedValue({ ...nothingNew, newBooks: plan.newBooks, rejected: twice })
    await open()
    await choose()
    expect(app.text()).toContain(texts.copy.notAlong(300))
    expect(has(app, 'button', texts.showAll(300))).toBe(true)
  })

  it('gives the keyboard to what is in the copy, and to the button when it is closed', async () => {
    await open()
    await choose()
    expect(keyboard()).toBe(texts.copy.askTitle)
    await press(app, texts.copy.cancel)
    expect(keyboard()).toBe(texts.copy.load)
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
    expect(has(app, 'button', texts.copy.confirm)).toBe(false)

    data.planImport.mockResolvedValue({ ...nothingNew, rejected: plan.rejected })
    await choose()
    expect(app.text()).not.toContain(texts.copy.allThere)
    expect(app.text()).toContain(texts.copy.nothingNew)
    expect(has(app, 'button', texts.copy.confirm)).toBe(false)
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
    await press(app, texts.copy.confirm)
    expect(isLocked(app)).toBe(true)
    expect(app.text()).toContain(copy.progress(200, 1000))
    expect(asksBeforeClosing()).toBe(true)
    await router.push('/')
    expect(path()).toBe('/account')

    const ended: ImportResult = {
      saved: 1,
      refused: [{ kind: 'book', id: 'n', title: 'Nej' }],
      alreadyThere: [{ kind: 'dogEar', id: 'k', title: 'Kom før' }],
    }
    finish(ended)
    await settle()
    expect(isLocked(app)).toBe(false)
    // What the plan left out is still only in the file.
    const missing = [...ended.refused, ...ended.alreadyThere, ...plan.differing]
    const told = [...copy.recordRows(missing), copy.rejectedHelp, texts.copy.savedCount(1), texts.copy.keepFile]
    for (const text of told) expect(app.text()).toContain(text)
    expect(has(app, 'heading', texts.copy.partlyTitle)).toBe(true)
    await router.push('/')
    expect(path()).toBe('/')
  })

  it('says what was saved and what was there when it looked', async () => {
    data.planImport.mockResolvedValue({ ...nothingNew, newBooks: plan.newBooks })
    await open()
    await choose()
    await press(app, texts.copy.confirm)
    expect(app.text()).toContain(texts.copy.savedCount(2))
    expect(app.text()).toContain(texts.copy.wasThere(4))
    expect(app.text()).not.toContain(texts.copy.keepFile)
  })

  it.each([
    ['refused', { ...result, refused: [{ kind: 'book', id: 'n', title: 'Nej' }] }],
    ['there from another place', { ...result, alreadyThere: [{ kind: 'book', id: 'n', title: 'Nej' }] }],
  ])('says that not all came along when the only thing wrong is one that was %s', async (_, one) => {
    data.planImport.mockResolvedValue({ ...nothingNew, newBooks: plan.newBooks })
    data.runImport.mockResolvedValue(one)
    await open()
    await choose()
    await press(app, texts.copy.confirm)
    expect(app.text()).toContain(texts.copy.partlyTitle)
    expect(app.text()).toContain(texts.copy.keepFile)
    for (const row of copy.recordRows([{ kind: 'book', id: 'n', title: 'Nej' }])) expect(app.text()).toContain(row)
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
    await press(app, texts.copy.confirm)
    user.value = null
    await settle()
    expect(path()).toBe('/sign-in')
    expect(isLocked(app)).toBe(false)
    stop(new AppError('signed-out'))
    await settle()
    user.value = anna
    await settle()
    expect(path()).toBe('/account')
    expect(app.text()).toContain(texts.copy.halfIn(formatDate(DAY)))
  })

  it('reminds her of a copy that is half in beside other messages, until she says that it is all right', async () => {
    data.runImport.mockRejectedValue(new AppError('import-interrupted'))
    await open()
    await choose()
    await press(app, texts.copy.confirm)
    const reminder = texts.copy.halfIn(formatDate(DAY))
    expect(app.text()).toContain(reminder)
    data.planImport.mockRejectedValueOnce(new AppError('not-a-copy'))
    await choose()
    expect(app.text()).toContain(errors['not-a-copy'])
    expect(app.text()).toContain(reminder)
    await choose()
    await press(app, texts.copy.cancel)
    // As when the page is loaded again.
    app.unmount()
    await open()
    expect(app.text()).toContain(reminder)
    await press(app, texts.copy.letBe)
    expect(app.text()).not.toContain(reminder)
    expect(keyboard()).toBe(texts.copy.load)
    app.unmount()
    await open()
    expect(app.text()).not.toContain(reminder)
  })
})

describe('taking a copy out', () => {
  it('gives the file to the browser, and says only that', async () => {
    data.exportCopy.mockResolvedValue({ filename: FILE, html: '<p>', unreadable: 2 })
    const given: string[] = []
    // Before the browser has had time to take the file, she would get an empty one.
    const letGo = vi.spyOn(URL, 'revokeObjectURL')
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      given.push(this.download, this.protocol)
    })
    await open()
    expect(app.text()).toContain(texts.copy.notSavedYet)
    await press(app, texts.copy.save)
    click.mockRestore()
    expect(given).toEqual([FILE, 'blob:'])
    expect(letGo).not.toHaveBeenCalled()
    expect(app.text()).toContain(copy.sent(FILE))
    expect(app.text()).toContain(copy.unreadable(2))
    expect(app.text()).not.toContain(texts.copy.notSavedYet)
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
    ;(get(app, 'button', texts.copy.save).element as HTMLElement).focus()
    await press(app, texts.copy.save)
    // A browser does this when the page is locked.
    ;(document.activeElement as HTMLElement).blur()
    finish({ filename: 'x.html', html: '', unreadable: 0 })
    await settle()
    expect(keyboard()).toBe(texts.copy.save)
  })
})

describe('deleting the account', () => {
  const ask = async () => {
    await press(app, texts.deletion.start)
    await fill(app, auth.passcode, 'made-up')
    await submit(app)
  }

  it('offers a copy first, and deletes nothing before the last question', async () => {
    await open()
    await press(app, texts.deletion.start)
    expect(app.text()).toContain(texts.deletion.copyFirst)
    // An empty password is not sent.
    await submit(app)
    expect(app.text()).toContain(texts.deletion.missingPassword)
    await fill(app, auth.passcode, 'made-up')
    await submit(app)
    expect(data.deleteAccount).not.toHaveBeenCalled()
    await press(app, texts.deletion.keep)
    expect(data.deleteAccount).not.toHaveBeenCalled()
  })

  it('does not keep the password when she changes her mind', async () => {
    await open()
    await press(app, texts.deletion.start)
    await fill(app, auth.passcode, 'made-up')
    await press(app, texts.deletion.cancel)
    await press(app, texts.deletion.start)
    expect(valueOf(app, auth.passcode)).toBe('')
  })

  it('does not keep the password when she says no to the last question', async () => {
    await open()
    await ask()
    await press(app, texts.deletion.keep)
    expect(valueOf(app, auth.passcode)).toBe('')
  })

  it('tells on the other pages that a deletion stopped, until she says that she keeps the account', async () => {
    user.value = { uid: 'gry', email: 'gry@example.com' }
    data.deleteAccount.mockRejectedValue(new AppError('deletion-interrupted'))
    await open()
    await ask()
    await press(app, texts.deletion.confirm)
    const isTold = () => app.text().includes(errors['deletion-interrupted'])
    // Here it stands where she can try again.
    expect(isTold()).toBe(true)
    await router.push('/')
    await settle()
    expect(isTold()).toBe(true)
    await press(app, texts.deletion.keepAfterAll)
    expect(isTold()).toBe(false)
    expect(keyboard()).toBe(bookshelf.menu.bookshelf)
    await router.push('/account')
    await settle()
    expect(isTold()).toBe(false)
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
    await press(app, texts.deletion.confirm)
    expect(localStorage).toHaveLength(2)
    await fill(app, auth.passcode, 'made-up')
    await submit(app)
    await press(app, texts.deletion.confirm)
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
    await press(app, texts.deletion.confirm)
    user.value = null
    await settle()
    // A page that is locked cannot have it.
    ;(document.activeElement as HTMLElement).blur()
    finish()
    await settle()
    expect(path()).toBe('/sign-in')
    expect(keyboard()).toBe(signIn.title['sign-in'])
  })

  it('keeps the place of the keyboard when the button is replaced, and when it is back', async () => {
    await open()
    await press(app, texts.deletion.start)
    expect(keyboard()).toContain(texts.deletion.copyFirst)
    await press(app, texts.deletion.cancel)
    expect(keyboard()).toBe(texts.deletion.start)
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
    await press(app, texts.deletion.confirm)
    expect(data.deleteAccount).toHaveBeenCalledWith({ method: 'password', password: 'made-up' })
    expect(drafts.value).toEqual([])
    expect(router.currentRoute.value.fullPath).toBe('/sign-in')
    expect(app.text()).toContain(texts.deletion.done)
    user.value = bo
    await settle()
    user.value = null
    await settle()
    expect(app.text()).not.toContain(texts.deletion.done)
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
    await press(app, texts.deletion.confirm)
    expect(router.currentRoute.value.fullPath).toBe('/sign-in')
    expect(app.text()).toContain(errors['sign-in-unknown'])
    expect(app.text()).not.toContain(texts.deletion.done)
    expect(isLocked(app)).toBe(false)
    // The book it belonged to is gone.
    expect(drafts.value).toEqual([])
    await press(app, texts.deletion.closeEnding)
    expect(app.text()).not.toContain(errors['sign-in-unknown'])
    expect(keyboard()).toBe(signIn.title['sign-in'])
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
    await press(app, texts.deletion.confirm)
    user.value = null
    await settle()
    user.value = bo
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
    await press(app, texts.deletion.confirm)
    user.value = null
    await settle()
    user.value = bo
    await settle()
    user.value = null
    finish()
    await settle()
    expect(path()).toBe('/sign-in')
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
    await press(app, texts.deletion.confirm)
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
    await press(app, texts.deletion.confirm)
    user.value = null
    await settle()
    // Then she comes to the shelf and not to this page.
    await router.push('/')
    keep({ uid: 'anna', bookId: undefined, newId: 'x', draft: newDraft(undefined, '2026-12-30') })
    user.value = anna
    await settle()
    expect(path()).toBe('/')
    expect(isLocked(app)).toBe(true)
    expect(app.text()).toContain(texts.deletion.running)
    // The text she was writing waits, as nothing can be saved now.
    expect(has(app, 'field', bookForm.title)).toBe(false)
    expect(asksBeforeClosing()).toBe(true)
    stop(new AppError('offline'))
    await settle()
    expect(isLocked(app)).toBe(false)
    expect(has(app, 'field', bookForm.title)).toBe(true)
    dropAllOf('anna')
  })

  it('shows a wrong password at the field, which is empty then, and says where to get a new one', async () => {
    data.deleteAccount.mockRejectedValue(new AppError('wrong-credentials'))
    await open()
    await ask()
    await press(app, texts.deletion.confirm)
    expect(errorsOn(app)).toEqual([texts.deletion.problems['wrong-credentials']])
    expect(get(app, 'field', auth.passcode).attributes('aria-invalid')).toBe('true')
    expect(isLocked(app)).toBe(false)
    expect(valueOf(app, auth.passcode)).toBe('')
    await submit(app)
    expect(app.text()).toContain(texts.deletion.missingPassword)
    await fill(app, auth.passcode, 'another')
    await submit(app)
    await press(app, texts.deletion.confirm)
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
      await fill(app, auth.passcode, 'made-up')
      await submit(app)
      await press(app, texts.deletion.confirm)
    }
    await open()
    await press(app, texts.deletion.start)
    await again()
    expect(app.text()).toContain(errors['deletion-interrupted'])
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
      await press(app, texts.deletion.start)
      expect(has(app, 'field', auth.passcode)).toBe(false)
      await press(app, auth.continueWith[method])
      expect(data.deleteAccount).not.toHaveBeenCalled()
      afterReading()
      get(app, 'button', texts.deletion.confirm).element.dispatchEvent(new MouseEvent('click', { bubbles: true }))
      expect(data.deleteAccount).toHaveBeenCalledWith({ method })
      await settle()
      expect(isLocked(app)).toBe(true)
      expect(app.text()).toContain(texts.deletion.runningWith[method])
      stop(new AppError('popup-closed'))
      await settle()
      expect(app.text()).toContain(texts.deletion.problems['popup-closed'])
    },
  )

  it('offers every way that belongs to the user', async () => {
    uses(['password', 'google', 'apple'])
    await open()
    await press(app, texts.deletion.start)
    expect(has(app, 'field', auth.passcode)).toBe(true)
    for (const name of Object.values(auth.continueWith)) expect(has(app, 'button', name)).toBe(true)
  })
})
