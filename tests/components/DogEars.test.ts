// The page with dog-ears, with an imitation of the database.
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DogEar, StoredBook } from '../../src/logic/types'
import { bookshelf } from '../../src/texts/bookshelf'
import { common } from '../../src/texts/common'
import { dogEars as texts } from '../../src/texts/dogEars'
import { anna, user } from './fakeAuth'
import { calls, ears, refusedEars, startWith } from './fakeLibrary'
import { errorsOn, fill, has, press, pressBeside, settle, submit, valueOf } from './user'

vi.mock('../../src/data/auth', () => import('./fakeAuth'))
vi.mock('../../src/data/library', () => import('./fakeLibrary'))

const { default: App } = await import('../../src/App.vue')
const { router } = await import('../../src/router')
const { useToast } = await import('../../src/composables/useToast')
const toast = useToast()
const { useKeptDrafts } = await import('../../src/composables/useKeptDrafts')

const haven: StoredBook = { id: 'a', title: 'Haven', status: 'reading' }
const quote: DogEar = { id: 'q', bookId: 'a', kind: 'quote', text: 'Vandet stod stille.', legacy: '{"x":1}', page: 3 }

let app: VueWrapper
beforeEach(async () => {
  vi.clearAllMocks()
  user.value = anna
  startWith([haven])
  // Kept text lives as long as the tab, which here is all the tests.
  useKeptDrafts().dropAllOf(anna.uid)
  await router.replace('/dog-ears')
  app = mount(App, { attachTo: document.body, global: { plugins: [router] } })
  await settle()
})
afterEach(async () => {
  toast.clear()
  app.unmount()
  await settle()
  vi.useRealTimers()
})

const bodyOf = () => app.text()

describe('a dog-ear whose book is gone', () => {
  it('is shown with its text, and is deleted only when she says so, with no offer that cannot be kept', async () => {
    ears.value = [{ id: 'lost', bookId: 'gone', kind: 'note', text: 'Skrevet i toget.' }]
    await settle()
    expect(bodyOf()).toContain('Skrevet i toget.')
    vi.useFakeTimers({ toFake: ['performance'] })
    await press(app, texts.orphans.delete('Skrevet i toget.'))
    expect(calls.deleteDogEar).not.toHaveBeenCalled()
    // The question takes no yes before there has been time to read it.
    vi.advanceTimersByTime(1000)
    await press(app, texts.confirm.delete)
    expect(calls.deleteDogEar).toHaveBeenCalledWith('lost')
    expect(has(app, 'button', bookshelf.undo)).toBe(false)
  })
})

describe('folding a dog-ear', () => {
  it('saves a quote on the chosen book, with its page', async () => {
    await press(app, texts.fold)
    await fill(app, texts.form.book, 'a')
    await fill(app, texts.form.text.quote, 'Lyset blev.')
    await fill(app, texts.form.page, '12')
    await submit(app)

    expect(calls.saveDogEar).toHaveBeenCalledOnce()
    expect(calls.saveDogEar.mock.calls[0]?.[0]).toMatchObject({
      bookId: 'a',
      kind: 'quote',
      text: 'Lyset blev.',
      page: 12,
    })
  })

  it('saves nothing without a book, and says what is missing', async () => {
    await press(app, texts.fold)
    await fill(app, texts.form.text.quote, 'Lyset blev.')
    await submit(app)

    expect(calls.saveDogEar).not.toHaveBeenCalled()
    expect(errorsOn(app)).toContain(texts.form.problems.book)
  })

  it('keeps what she wrote when the form is closed', async () => {
    await press(app, texts.fold)
    await fill(app, texts.form.text.quote, 'Halvt skrevet')
    await press(app, common.back)
    await press(app, texts.fold)

    expect(valueOf(app, texts.form.text.quote)).toBe('Halvt skrevet')
  })

  it('keeps what the form does not show, and lets an emptied page go', async () => {
    ears.value = [quote]
    await settle()
    await press(app, texts.edit('Haven'))
    await fill(app, texts.form.page, '')
    await submit(app)

    const saved = calls.saveDogEar.mock.calls[0]?.[0]
    expect(saved).toMatchObject({ id: 'q', legacy: '{"x":1}', text: 'Vandet stod stille.' })
    expect(saved).not.toHaveProperty('page')
  })
})

describe('deleting a dog-ear', () => {
  beforeEach(async () => {
    ears.value = [quote]
    await settle()
    vi.useFakeTimers({ toFake: ['performance'] })
    await press(app, texts.delete('Haven'))
    vi.advanceTimersByTime(1000)
  })

  it('keeps it when she says so', async () => {
    await press(app, texts.confirm.keep)

    expect(calls.deleteDogEar).not.toHaveBeenCalled()
    expect(bodyOf()).toContain('Vandet stod stille.')
  })

  it('can be taken back', async () => {
    await press(app, texts.confirm.delete)
    expect(bodyOf()).not.toContain('Vandet stod stille.')
    await press(app, bookshelf.undo)

    expect(ears.value).toStrictEqual([quote])
  })
})

describe('text that is not saved', () => {
  it('is kept when she closes a dog-ear she was changing', async () => {
    ears.value = [quote]
    await settle()
    await press(app, texts.edit('Haven'))
    await fill(app, texts.form.text.quote, 'Vandet løb.')
    await press(app, common.back)
    await press(app, texts.edit('Haven'))

    expect(valueOf(app, texts.form.text.quote)).toBe('Vandet løb.')
  })

  it('is not closed by a press beside the dog-ear', async () => {
    ears.value = [quote]
    await settle()
    await press(app, texts.edit('Haven'))
    await fill(app, texts.form.text.quote, 'Vandet løb.')
    await pressBeside(app)

    expect(valueOf(app, texts.form.text.quote)).toBe('Vandet løb.')
    expect(app.text()).toContain(common.unsaved)
  })

  it('is still there when she has been on another page', async () => {
    await press(app, texts.fold)
    await fill(app, texts.form.text.quote, 'Halvt skrevet')
    await press(app, common.back)
    await router.replace('/')
    await settle()
    await router.replace('/dog-ears')
    await settle()
    await press(app, texts.fold)

    expect(valueOf(app, texts.form.text.quote)).toBe('Halvt skrevet')
  })

  it('is opened again when the server refused it, and can be let go', async () => {
    refusedEars.value = [quote]
    await settle()
    expect(valueOf(app, texts.form.text.quote)).toBe(quote.text)

    vi.useFakeTimers({ toFake: ['performance'] })
    await press(app, common.back)
    vi.advanceTimersByTime(1000)
    await press(app, texts.confirm.delete)

    expect(refusedEars.value).toEqual([])
    expect(calls.saveDogEar).not.toHaveBeenCalled()
  })
})

describe('finding dog-ears', () => {
  const broen: StoredBook = { id: 'b', title: 'Broen', status: 'reading' }
  const note: DogEar = { id: 'n', bookId: 'b', kind: 'note', text: 'Husk broen.' }
  beforeEach(async () => {
    startWith([haven, broen])
    ears.value = [quote, note]
    await settle()
  })

  it('searches across the books', async () => {
    await fill(app, texts.search.label, 'husk')

    expect(bodyOf()).toContain('Husk broen.')
    expect(bodyOf()).not.toContain('Vandet stod stille.')
  })

  it('shows one book, and chooses it in a new dog-ear', async () => {
    await press(app, texts.openBook('Haven'))

    expect(bodyOf()).not.toContain('Husk broen.')
    await press(app, texts.fold)
    expect(valueOf(app, texts.form.book)).toBe('a')
  })

  it('shows only those with a heart among the favorites', async () => {
    ears.value = [quote, { ...quote, id: 'h', text: 'Et hjerte.', isFavorite: true }]
    await settle()
    await press(app, texts.tabs.favorites)

    expect(bodyOf()).toContain('Et hjerte.')
    expect(bodyOf()).not.toContain('Vandet stod stille.')
  })

  it('lets a corrected name follow their quotes', async () => {
    const person: DogEar = { id: 'p', bookId: 'a', kind: 'character', characterName: 'Holm' }
    ears.value = [
      { ...quote, characterName: 'Holm' },
      { ...person, text: 'Naboen.' },
    ]
    await settle()
    await press(app, texts.edit('Holm'))
    await fill(app, texts.form.person, 'Fru Holm')
    await submit(app)

    expect(ears.value.map(({ characterName }) => characterName)).toEqual(['Fru Holm', 'Fru Holm'])
  })

  it('shows the chosen book and not an old search', async () => {
    await fill(app, texts.search.label, 'Husk')
    await press(app, texts.openBook('Broen'))
    await press(app, texts.books.all)

    expect(valueOf(app, texts.search.label)).toBe('')
  })

  it('shows the new dog-ear after folding from the favorites', async () => {
    await press(app, texts.tabs.favorites)
    await press(app, texts.fold)
    await fill(app, texts.form.book, 'a')
    await fill(app, texts.form.text.quote, 'Nyt citat.')
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    await submit(app)
    vi.advanceTimersByTime(750)
    vi.useRealTimers()

    await vi.waitFor(() => expect(router.currentRoute.value.query).toEqual({}))
    await settle()
    expect(bodyOf()).toContain('Nyt citat.')
  })

  it('takes no book from the address that is not on the shelf', async () => {
    await router.replace('/dog-ears?book=nope')
    await settle()

    expect(bodyOf()).toContain('Husk broen.')
  })
})
