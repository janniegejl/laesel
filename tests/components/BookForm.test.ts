import { enableAutoUnmount, mount, type DOMWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import PhotoPicker from '../../src/components/molecules/PhotoPicker.vue'
import AppDialog from '../../src/components/organisms/AppDialog.vue'
import BookForm from '../../src/components/organisms/BookForm.vue'
import type { BookDraft, FormProblem } from '../../src/logic/bookForm'
import type { StoredBook } from '../../src/logic/types'
import { bookForm as texts } from '../../src/texts/bookForm'
import { bookshelf as shelf } from '../../src/texts/bookshelf'
import { common } from '../../src/texts/common'
import { rating } from '../../src/texts/rating'
import { errorsOn, fill, get, has, keyboard, press, settle, submit, tick, valueOf } from './user'

enableAutoUnmount(afterEach)

const today = '2026-12-30'
/** As the database holds it: some fields empty, some missing. */
const garden: StoredBook = {
  id: 'garden',
  title: 'Haven bag muren',
  author: 'Ida Lund',
  country: '',
  status: 'read',
  started: '2026-01-02',
  finished: '2026-02-10',
  rating: 4,
  pages: 312,
  review: 'God.',
  coverImage: 'forsider/haven.jpg',
  companionIds: ['fyret'],
  previousReads: [{ finished: '2020-05-01' }],
  legacy: '{"sprog":"dansk"}',
}
const TOO_LONG = 'a'.repeat(20_001)

const open = (book?: StoredBook, draft?: BookDraft, books: StoredBook[] = []) =>
  mount(BookForm, {
    props: { ...(book && { book }), ...(draft && { draft }), today, dogEarCount: 0, books },
    attachTo: document.body,
  })
type Form = ReturnType<typeof open>

/** Everything that was saved, one entry for each time. */
async function save(form: Form) {
  await submit(form)
  return form.emitted<[Partial<StoredBook>]>('save')?.map(([changes]) => changes) ?? []
}
/** As a browser does it: a date that is half written has no value. */
async function writeHalf(form: Form, name: string) {
  Object.defineProperty(get(form, 'field', name).element, 'validity', { value: { badInput: true }, configurable: true })
  await fill(form, name, '')
}
/** What the page keeps, so that Fortryd can open the form again. */
const leave = (form: Form) => {
  ;(form.vm as unknown as { cancel: () => void }).cancel()
  const [isDirty, draft] = form.emitted<[boolean, BookDraft]>('cancel')?.at(-1) ?? []
  if (!draft) throw new Error('The form gave no draft')
  return { isDirty, draft }
}

describe('a new book', () => {
  it('is being read from today, and only what is filled in is saved', async () => {
    const form = open()
    expect(valueOf(form, texts.started)).toBe(today)
    await fill(form, texts.title, '  Fyret ')
    expect(await save(form)).toStrictEqual([{ title: 'Fyret', status: 'reading', started: today }])
  })

  it('needs a title', async () => {
    const form = open()
    await fill(form, texts.title, '   ')
    expect(await save(form)).toEqual([])
    expect(errorsOn(form)).toEqual([texts.problem(texts.title, { kind: 'missing-title' })])
  })
})

describe('help from the books on the shelf', () => {
  const books: StoredBook[] = [
    { id: 'a', title: 'Haven', author: 'Ida Lund', country: 'Danmark', authorGender: 'woman', status: 'read' },
  ]
  const openWithShelf = () => mount(BookForm, { props: { books, today, dogEarCount: 0 }, attachTo: document.body })

  it('fills in the country and the gender of an author chosen with the keyboard, without saving', async () => {
    const form = openWithShelf()
    await fill(form, texts.title, 'Fyret')
    const author = get(form, 'field', texts.author)
    await author.trigger('focusin')
    await fill(form, texts.author, 'lun')
    await author.trigger('keydown', { key: 'ArrowDown' })
    await author.trigger('keydown', { key: 'Enter' })
    expect(form.emitted('save')).toBeUndefined()
    expect(await save(form)).toMatchObject([{ author: 'Ida Lund', country: 'Danmark', authorGender: 'woman' }])
  })

  it('asks when the book is there already, and lets her say that it is another', async () => {
    const form = openWithShelf()
    await fill(form, texts.title, 'haven')
    await press(form, texts.help.readAgain)
    expect(form.emitted('useExisting')).toEqual([['a', 'readAgain']])
    await press(form, texts.help.other)
    expect(await save(form)).toMatchObject([{ title: 'haven' }])
  })
})

describe('only what she changed is sent', () => {
  it('sends nothing from a form she has not touched', async () => {
    const form = open(garden)
    expect(await save(form)).toStrictEqual([{}])
    expect(leave(form).isDirty).toBe(false)
  })

  it('leaves alone what the form does not show or cannot show', async () => {
    // The pages were set aside at import, and half a page cannot be written.
    const { pages, ...withoutPages } = garden
    const odd = { ...withoutPages, legacy: `{"pages":"${pages ?? ''} s."}`, started: '2026', currentPage: 12.5 }
    const form = open(odd)
    await fill(form, texts.title, 'Haven')
    expect(await save(form)).toStrictEqual([{ title: 'Haven' }])
  })

  it('removes a field she empties, and does not take empty for 0', async () => {
    const form = open(garden)
    await fill(form, texts.author, '')
    await fill(form, texts.pages, '')
    await fill(form, texts.finished, '')
    await tick(form, rating.remove)
    // Nothing but spaces is as empty as it was.
    await fill(form, texts.country, '  ')
    expect(await save(form)).toStrictEqual([
      { author: undefined, rating: undefined, pages: undefined, finished: undefined },
    ])
  })

  it('keeps a genre in her own words until she chooses another', async () => {
    const hers = 'Krimi'
    const form = open({ ...garden, genre: 'other', customGenre: hers })
    const genre = get(form, 'field', texts.genre).element as unknown as HTMLSelectElement
    expect(genre.selectedOptions[0]?.text).toBe(hers)
    expect(await save(form)).toStrictEqual([{}])

    await fill(form, texts.genre, 'novel')
    expect((await save(form)).at(-1)).toStrictEqual({ genre: 'novel', customGenre: undefined })
  })
})

// These go through whatever is in the form, so a new field is tried too without a line here.
describe('everything there is to fill in', () => {
  /** Read now, so there is also a page she has come to. */
  const reading: StoredBook = { ...garden, status: 'reading', currentPage: 40 }
  type Control = DOMWrapper<HTMLInputElement>
  // A file cannot be typed into, so the picture is tried by itself below.
  const controlsOf = (form: Form) =>
    form.findAll<HTMLInputElement>('input:not([type=file]), select, textarea, button[aria-pressed]')
  const isText = ({ element }: Control) => !['date', 'color', 'radio', 'checkbox'].includes(element.type)
  const isNumber = (control: Control) => control.attributes('inputmode') === 'numeric'
  const dayAfter = (date: string) => date.replace(/\d$/, (digit) => String(Number(digit) + 1))

  /** Another value than the one that is there, which can be saved. */
  function change(control: Control) {
    const { element } = control
    if (element.tagName === 'BUTTON') return control.trigger('click')
    if (['radio', 'checkbox'].includes(element.type)) return control.setValue(!element.checked)
    if (element instanceof HTMLSelectElement) {
      return control.setValue([...element.options].find(({ selected }) => !selected)?.value)
    }
    if (element.type === 'color') return control.setValue('#123456')
    if (element.type === 'date') return control.setValue(dayAfter(element.value))
    return control.setValue(isNumber(control) ? '7' : 'Noget andet')
  }

  /** What she sees in every field. */
  const seenIn = (form: Form) =>
    controlsOf(form).map(({ element }) => [element.value, element.checked, element.ariaPressed])

  it('is saved, comes back after leaving, and belongs to a field of its own', async () => {
    const before = leave(open(reading)).draft.values
    const fields = Object.keys(before) as (keyof typeof before)[]
    const changed = new Set<string>()
    const tryOne = async (name: string, act: (form: Form) => Promise<unknown>, books?: StoredBook[]) => {
      const form = open(reading, undefined, books)
      await act(form)
      const seen = seenIn(form)
      const { isDirty, draft } = leave(form)
      expect(isDirty, `${name} is noticed`).toBe(true)
      for (const field of fields) if (draft.values[field] !== before[field]) changed.add(field)
      const [saved] = await save(form)
      expect(Object.keys(saved ?? {}), `${name} is saved`).not.toEqual([])
      const again = open(reading, draft, books)
      expect(seenIn(again), `${name} is shown again`).toEqual(seen)
      expect(await save(again), `${name} comes back`).toStrictEqual([saved])
      form.unmount()
    }
    const all = open(reading)
    for (const [index, control] of controlsOf(all).entries()) {
      if (control.element.type === 'radio' && control.element.checked) continue
      if (control.attributes('aria-pressed') === 'true') continue
      await tryOne(control.html(), (form) => change(controlsOf(form)[index] ?? control))
    }
    await tryOne(texts.onlyYear, (form) => press(form, texts.onlyYear))
    // The browser cannot make a picture here, so it comes as the picker gives it.
    await tryOne(texts.photo.take, async (form) => {
      await form.getComponent(PhotoPicker).setValue('data:image/jpeg;base64,AAAA')
    })
    // A companion is chosen from a list, and removed with a button, when there are other books on the shelf.
    const other: StoredBook = { id: 'other', title: 'Fyret', status: 'read' }
    const choose = async (form: Form) => {
      const search = get(form, 'field', texts.companions.label)
      await search.trigger('focusin')
      await search.setValue('Fyr')
      await form.get('[role=option]').trigger('click')
    }
    await tryOne(texts.companions.label, choose, [reading, other])
    const named = { ...other, companionNotes: reading.title }
    const unchoose = (form: Form) => press(form, texts.companions.remove(other.title))
    await tryOne(texts.companions.remove(other.title), unchoose, [reading, named])
    // A field that is missing here is stored in the book, but there is nowhere to fill it in.
    expect(fields.filter((field) => !changed.has(field))).toEqual([])
  })

  it('goes to the part of the book that its name says', async () => {
    const form = open(garden)
    await fill(form, texts.author, 'Otto Falk')
    await fill(form, texts.country, 'Norge')
    await fill(form, texts.review, 'Endnu bedre.')
    await fill(form, texts.summary, 'En have.')
    await fill(form, texts.finished, '2026-02-11')
    await tick(form, rating.outOfFive(2))
    await tick(form, texts.favorite)
    await tick(form, texts.audiobook)
    await tick(form, texts.source.borrowed)
    expect(await save(form)).toStrictEqual([
      {
        author: 'Otto Falk',
        country: 'Norge',
        review: 'Endnu bedre.',
        summary: 'En have.',
        finished: '2026-02-11',
        rating: 2,
        isFavorite: true,
        isAudiobook: true,
        isBorrowed: true,
      },
    ])
  })

  it('is told about when it is wrong, and the keyboard is put in the first one', async () => {
    const form = open(reading)
    const wrong = controlsOf(form).filter(
      (control) =>
        ['INPUT', 'TEXTAREA'].includes(control.element.tagName) && (isText(control) || control.element.type === 'date'),
    )
    const right = wrong.map(({ element }) => element.value)
    expect(wrong.length).toBeGreaterThan(1)
    for (const control of wrong) await control.setValue(control.element.type === 'date' ? '0202-03-14' : TOO_LONG)
    for (const [index, control] of wrong.entries()) {
      expect(await save(form)).toEqual([])
      expect(errorsOn(form)).toHaveLength(wrong.length - index)
      expect(document.activeElement).toBe(control.element)
      await control.setValue(right[index])
    }
    expect(await save(form)).toStrictEqual([{}])
  })
})

describe('dates', () => {
  const fyret: StoredBook = { id: 'fyret', title: 'Fyret', status: 'reading', started: '2026-12-01' }

  it('has today as the finish date when the book becomes read', async () => {
    const form = open(fyret)
    await tick(form, shelf.status.read)
    expect(valueOf(form, texts.finished)).toBe(today)
    expect(await save(form)).toStrictEqual([{ status: 'read', finished: today }])
  })

  it('can be only a year, which must be there', async () => {
    const form = open({ ...garden, started: '' })
    await press(form, texts.onlyYear)
    expect(valueOf(form, texts.finished)).toBe('2026')
    await fill(form, texts.finished, '')
    expect(await save(form)).toEqual([])
    expect(errorsOn(form)).toEqual([texts.problem(texts.finished, { kind: 'invalid-year' })])
    await fill(form, texts.finished, '2025')
    expect(errorsOn(form)).toEqual([])
    expect(await save(form)).toStrictEqual([{ finished: '2025' }])
  })

  it('are not disturbed by the button for the year', async () => {
    const form = open()
    await tick(form, shelf.status.read)
    // Otherwise the field is left first, and an error that shows up moves the button away from the pointer.
    const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true })
    get(form, 'button', texts.onlyYear).element.dispatchEvent(down)
    expect(down.defaultPrevented).toBe(true)

    await press(form, texts.onlyYear)
    await writeHalf(form, texts.started)
    await press(form, texts.wholeDate)
    expect(valueOf(form, texts.started)).toBe('')
    expect(await save(form)).toEqual([])
  })

  it('tell in words when only the year of the start is known', async () => {
    const form = open({ ...garden, started: '2026' })
    const hint = get(form, 'field', texts.started).attributes('aria-describedby') ?? ''
    expect(document.getElementById(hint)?.textContent).toBe(texts.startedIn('2026'))
    await fill(form, texts.finished, '2025-12-31')
    expect(await save(form)).toEqual([])
    expect(errorsOn(form)).toEqual([texts.problem(texts.finished, { kind: 'finished-before-started' })])
  })

  it('stops a date that is only half written, which the browser gives as empty', async () => {
    const form = open(garden)
    await writeHalf(form, texts.finished)
    expect(await save(form)).toEqual([])
    expect(errorsOn(form)).toEqual([texts.problem(texts.finished, { kind: 'unfinished-date' })])
    // Also after looking at another status meanwhile.
    await tick(form, shelf.status.want)
    await tick(form, shelf.status.reading)
    expect(await save(form)).toEqual([])
  })

  it.each([undefined, garden])('are the last whole ones after leaving in the middle of writing', async (book) => {
    const form = open(book)
    await fill(form, texts.title, 'Haven')
    await tick(form, shelf.status.read)
    await fill(form, texts.started, '2026-04-04')
    await fill(form, texts.finished, '2026-05-05')
    await writeHalf(form, texts.started)
    await writeHalf(form, texts.finished)
    const again = open(book, leave(form).draft)
    expect((await save(again))[0]).toMatchObject({ started: '2026-04-04', finished: '2026-05-05' })
  })

  it('are gone when she has removed one part after another, which the browser only tells of the first time', async () => {
    const removeParts = async (form: Form) => {
      await writeHalf(form, texts.finished)
      Object.defineProperty(get(form, 'field', texts.finished).element, 'validity', { value: { badInput: false } })
    }
    const left = open(garden)
    await removeParts(left)
    const { isDirty, draft } = leave(left)
    expect(isDirty).toBe(true)
    expect(await save(open(garden, draft))).toStrictEqual([{ finished: undefined }])

    const switched = open(garden)
    await removeParts(switched)
    await press(switched, texts.onlyYear)
    expect(valueOf(switched, texts.finished)).toBe('')
  })

  it('count as a change when only half of one is written', async () => {
    const form = open(garden)
    await writeHalf(form, texts.started)
    const { isDirty, draft } = leave(form)
    expect(isDirty).toBe(true)
    expect(await save(open(garden, draft))).toStrictEqual([{}])
  })
})

describe('a book that becomes read', () => {
  const book: StoredBook = { id: 'fyret', title: 'Fyret', status: 'reading', started: '2026-12-01' }
  const done = async () => {
    const form = open(book)
    await tick(form, shelf.status.read)
    await form.find('form').trigger('submit')
    await settle()
    return form
  }

  it('is asked about once, and saved as it is when she says so', async () => {
    const form = await done()
    expect(form.emitted('save')).toBeUndefined()
    await press(form, texts.askMore.no)
    expect(form.emitted('save')).toHaveLength(1)
  })

  it('stays open when she will fill in, and is then saved without asking again', async () => {
    const form = await done()
    await press(form, texts.askMore.yes)
    expect(form.emitted('save')).toBeUndefined()
    expect(has(form, 'button', texts.askMore.no)).toBe(false)
    await form.find('form').trigger('submit')
    await settle()
    expect(form.emitted('save')).toHaveLength(1)
  })
})

describe('what cannot be saved is told and never changed', () => {
  it.each<[string, FormProblem]>([
    ['312,5', { kind: 'not-a-whole-number' }],
    ['abc', { kind: 'not-a-whole-number' }],
    ['100001', { kind: 'too-high', limit: 100_000 }],
  ])('%s pages', async (typed, problem) => {
    const form = open(garden)
    await fill(form, texts.pages, typed)
    expect(await save(form)).toEqual([])
    expect(errorsOn(form)).toEqual([texts.problem(texts.pages, problem)])
    expect(valueOf(form, texts.pages)).toBe(typed)
  })

  it('shows the field again when what is wrong stands in one that was hidden', async () => {
    const form = open({ id: 'fyret', title: 'Fyret', status: 'reading' })
    await fill(form, texts.currentPage, 'abc')
    await tick(form, shelf.status.read)
    expect(await save(form)).toEqual([])
    expect(valueOf(form, texts.currentPage)).toBe('abc')
  })

  it('counts an emoji as two characters, as the database does', async () => {
    const form = open(garden)
    await fill(form, texts.title, '📚'.repeat(250))
    expect(await save(form)).toHaveLength(1)
    await fill(form, texts.title, `${'📚'.repeat(250)}!`)
    expect(await save(form)).toHaveLength(1)
    expect(errorsOn(form)).toEqual([texts.problem(texts.title, { kind: 'too-long', limit: 500, length: 501 })])
  })
})

describe('another device', () => {
  it('does not change what stands in the form, and what it wrote in other fields is left alone', async () => {
    const form = open(garden)
    await fill(form, texts.title, 'Min titel')
    await form.setProps({ book: { ...garden, title: 'En anden titel', author: 'Otto Falk', finished: '2025' } })
    expect(valueOf(form, texts.author)).toBe('Ida Lund')
    expect(await save(form)).toStrictEqual([{ title: 'Min titel' }])
  })

  it('has the last word where she has changed her mind', async () => {
    const form = open(garden)
    await fill(form, texts.title, 'Noget andet')
    // In the middle of it, so the form must not take this for something she has changed.
    await form.setProps({ book: { ...garden, title: 'Haven ved havet' } })
    await fill(form, texts.title, garden.title)
    expect(await save(form)).toStrictEqual([{}])
  })

  it('cannot turn the form into a new book by deleting the one she is editing', async () => {
    const form = open(garden)
    await fill(form, texts.review, 'Endnu bedre.')
    await fill(form, texts.author, '')
    await form.setProps({ book: undefined })
    expect(has(form, 'button', texts.delete.button)).toBe(true)
    expect(await save(form)).toStrictEqual([{ author: undefined, review: 'Endnu bedre.' }])
  })
})

describe('a book that is missing for a while', () => {
  it('is picked up again when it comes back, so what she empties is removed', async () => {
    const first = open(garden)
    await fill(first, texts.author, 'Ida')
    const form = open(undefined, leave(first).draft)
    await fill(form, texts.author, '')
    await form.setProps({ book: garden })
    expect(await save(form)).toStrictEqual([{ author: undefined }])
  })

  it('never takes the place of a new one', async () => {
    const form = open()
    await form.setProps({ book: garden })
    expect(has(form, 'button', texts.delete.button)).toBe(false)
  })
})

describe('leaving without saving', () => {
  it('gives the page what it needs to bring everything back', async () => {
    const form = open(garden)
    await fill(form, texts.review, 'Endnu bedre.')
    await fill(form, texts.pages, 'abc')
    const { isDirty, draft } = leave(form)
    expect(isDirty).toBe(true)

    // Meanwhile the author was corrected on another device, which is no change of hers.
    const again = open({ ...garden, author: 'Otto Falk' }, draft)
    expect(valueOf(again, texts.pages)).toBe('abc')
    await fill(again, texts.pages, '312')
    expect(leave(again).isDirty).toBe(true)
    expect(await save(again)).toStrictEqual([{ review: 'Endnu bedre.' }])
  })
})

describe('deleting', () => {
  it('asks first, and tells that the dog-ears go too', async () => {
    const form = open(garden)
    await form.setProps({ dogEarCount: 2 })
    await press(form, texts.delete.button)
    expect(form.text()).toContain(texts.delete.question(garden.title))
    expect(form.text()).toContain(texts.delete.consequence(2))
    await press(form, texts.delete.keep)
    expect(form.emitted('remove')).toBeUndefined()
    expect(has(form, 'button', texts.delete.confirm)).toBe(false)
    await press(form, texts.delete.button)
    await press(form, texts.delete.confirm)
    expect(form.emitted('remove')).toHaveLength(1)
  })
})

describe('a book she is done with', () => {
  it('is checked also when she will not fill in more', async () => {
    const book: StoredBook = { ...garden, status: 'reading', started: '2027-03-01', finished: '' }
    const form = mount(BookForm, {
      props: { book, today, dogEarCount: 0, startsFinished: true },
      attachTo: document.body,
    })
    await settle()
    await press(form, texts.askMore.no)
    expect(form.emitted('save')).toBeUndefined()
    expect(errorsOn(form)).not.toEqual([])
  })

  it('shows the library, which an older version can write, over what else it says', () => {
    const form = open({ ...garden, isOwnBook: true, isLibraryBook: true })
    expect((get(form, 'choice', texts.library).element as HTMLInputElement).checked).toBe(true)
  })
})

describe('AppDialog', () => {
  it('starts in the first field and says when it is closed, but not when the page takes it away', async () => {
    const first = texts.author
    const dialog = mount(AppDialog, {
      props: { title: texts.edit },
      slots: { default: `<input aria-label="${first}">` },
      attachTo: document.body,
    })
    await nextTick()
    expect(keyboard()).toBe(first)
    // Beside the dialog, where a click must not lose anything.
    await dialog.get('dialog').trigger('click')
    expect(dialog.emitted('close')).toBeUndefined()
    await press(dialog, common.back)
    expect(dialog.emitted('close')).toHaveLength(1)

    const onClose = vi.fn()
    mount(AppDialog, { props: { title: texts.edit, onClose } }).unmount()
    expect(onClose).not.toHaveBeenCalled()
  })
})
