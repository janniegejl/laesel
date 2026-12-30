// The page in the whole app, with an imitation of what moves copies and deletes the account.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import type { ImportPlan, ImportResult } from '../../src/data/copy'
import { AppError } from '../../src/logic/appError'
import { newDraft } from '../../src/logic/bookForm'
import { account as texts } from '../../src/texts/account'
import { copy } from '../../src/texts/copy'
import { errors } from '../../src/texts/errors'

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
    deleteAccount: (credentials: unknown) => runAlone('deletion', () => data.deleteAccount(credentials)),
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
  user.value = anna
  uses(['password'])
  data.planImport.mockResolvedValue(plan)
  data.runImport.mockResolvedValue(result)
})
afterEach(async () => {
  app.unmount()
  await router.push('/components')
})

const button = (name: string) => app.findAll('button').find((one) => one.text() === name)
const press = async (name: string) => {
  const found = button(name)
  if (!found) throw new Error(`There is no button "${name}"`)
  await found.trigger('click')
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

  it('has nothing to say yes to when nothing is new', async () => {
    data.planImport.mockResolvedValue(nothingNew)
    await open()
    await choose()
    expect(app.text()).toContain(texts.copy.allThere)
    expect(button(texts.copy.confirm)).toBeUndefined()

    data.planImport.mockResolvedValue({ ...nothingNew, rejected: plan.rejected })
    await choose()
    expect(app.text()).not.toContain(texts.copy.allThere)
    expect(app.text()).toContain(texts.copy.nothingNew)
    expect(button(texts.copy.confirm)).toBeUndefined()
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
    expect(shown).not.toContain(texts.copy.allBack)
    expect(shown).toContain('1 ting blev gemt.')
    await router.push('/')
    expect(router.currentRoute.value.path).toBe('/')
  })

  it('says that everything is back only when it is', async () => {
    data.planImport.mockResolvedValue({ ...nothingNew, newBooks: plan.newBooks })
    await open()
    await choose()
    await press(texts.copy.confirm)
    expect(app.text()).toContain(texts.copy.allBack)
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
    expect(app.text()).toContain(errors['import-interrupted'])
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
    expect(button(texts.deletion.keep)?.classes()).toContain('primary')
    await press(texts.deletion.keep)
    expect(data.deleteAccount).not.toHaveBeenCalled()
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

  it('shows a wrong password at the field, and can be tried again', async () => {
    data.deleteAccount.mockRejectedValue(new AppError('wrong-credentials'))
    await open()
    await ask()
    await press(texts.deletion.confirm)
    expect(app.get('.text-field [role=alert]').text()).toBe(errors['wrong-credentials'])
    expect(isLocked()).toBe(false)
    await app.get('form').trigger('submit')
    await press(texts.deletion.confirm)
    expect(data.deleteAccount).toHaveBeenCalledTimes(2)
  })

  it('has no field for someone who only uses Google, and opens its window from the last click', async () => {
    uses(['google'])
    data.deleteAccount.mockReturnValue(new Promise(() => {}))
    await open()
    await press(texts.deletion.start)
    expect(app.find('input[type=password]').exists()).toBe(false)
    await press(texts.deletion.withGoogle)
    button(texts.deletion.confirm)?.element.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(data.deleteAccount).toHaveBeenCalledWith({ method: 'google' })
    await settle()
    expect(isLocked()).toBe(true)
  })
})
