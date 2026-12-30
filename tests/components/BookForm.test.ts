import { mount, type VueWrapper } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import AppDialog from '../../src/components/organisms/AppDialog.vue'
import BookForm from '../../src/components/organisms/BookForm.vue'
import ComponentGallery from '../../src/components/pages/ComponentGallery.vue'
import type { BookDraft } from '../../src/logic/bookForm'
import type { StoredBook } from '../../src/logic/types'
import { router } from '../../src/router'
import { afterReading } from './clock'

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

const open = (book?: StoredBook, draft?: BookDraft) =>
  mount(BookForm, { props: { ...(book && { book }), ...(draft && { draft }), today, dogEarCount: 0 } })
type Form = ReturnType<typeof open>

const isLabelled = (label: string) => (element: { text: () => string }) => element.text() === label
function field(form: Pick<VueWrapper, 'findAll' | 'get'>, label: string) {
  const id = form.findAll('label').find(isLabelled(label))?.attributes('for') ?? ''
  return form.get<HTMLInputElement>(`[id="${id}"]`)
}
const valueOf = (form: Form, label: string) => field(form, label).element.value
const press = (form: Pick<VueWrapper, 'findAll'>, label: string) => {
  afterReading()
  const found = form.findAll('button').find(isLabelled(label))
  if (!found) throw new Error(`There is no button "${label}"`)
  return found.trigger('click')
}
const toggle = (form: Form, label: string) =>
  form.findAll('label').find(isLabelled(label))?.get('input').setValue(true) ?? Promise.reject(new Error(label))
/** Everything that was saved, one entry for each time. */
async function save(form: Form) {
  await form.get('form').trigger('submit')
  return form.emitted<[Partial<StoredBook>]>('save')?.map(([changes]) => changes) ?? []
}
/** As a browser does it: a date that is half written has no value. */
async function writeHalf(form: Form, label: string) {
  const { element } = field(form, label)
  Object.defineProperty(element, 'validity', { value: { badInput: true }, configurable: true })
  await field(form, label).setValue('')
}
const errors = (form: Form) => form.findAll('[role="alert"]').map((error) => error.text())
/** What the page keeps, so that Fortryd can open the form again. */
const leave = (form: Form) => {
  ;(form.vm as unknown as { cancel: () => void }).cancel()
  return form.emitted<[boolean, BookDraft]>('cancel')?.at(-1) ?? []
}

describe('a new book', () => {
  it('is being read from today, and only what is filled in is saved', async () => {
    const form = open()
    expect(valueOf(form, 'Status')).toBe('reading')
    expect(valueOf(form, 'Startet')).toBe(today)
    await field(form, 'Titel').setValue('  Fyret ')
    expect(await save(form)).toStrictEqual([{ title: 'Fyret', status: 'reading', started: today }])
  })

  it('needs a title', async () => {
    const form = open()
    await field(form, 'Titel').setValue('   ')
    expect(await save(form)).toEqual([])
    expect(errors(form)).toEqual(['Bogen skal have en titel.'])
  })

  it('has no dates when it is only wished for', async () => {
    const form = open()
    await field(form, 'Titel').setValue('Fyret')
    await field(form, 'Status').setValue('want')
    expect(await save(form)).toStrictEqual([{ title: 'Fyret', status: 'want' }])
  })
})

describe('only what she changed is sent', () => {
  it('sends nothing from a form she has not touched', async () => {
    const form = open(garden)
    expect(await save(form)).toStrictEqual([{}])
    expect(leave(form)[0]).toBe(false)
  })

  it('leaves alone what the form does not show or cannot show', async () => {
    // The pages were set aside at import, and half a page cannot be written.
    const { pages, ...withoutPages } = garden
    const odd = { ...withoutPages, legacy: `{"pages":"${pages ?? ''} s."}`, started: '2026', currentPage: 12.5 }
    const form = open(odd)
    await field(form, 'Titel').setValue('Haven')
    expect(await save(form)).toStrictEqual([{ title: 'Haven' }])
  })

  it('removes a field she empties, and does not take empty for 0', async () => {
    const form = open(garden)
    await field(form, 'Forfatter').setValue('')
    await field(form, 'Antal sider').setValue('')
    await field(form, 'Færdig').setValue('')
    await form.get('input[type="radio"][value="0"]').setValue()
    // Nothing but spaces is as empty as it was.
    await field(form, 'Land').setValue('  ')
    expect(await save(form)).toStrictEqual([
      { author: undefined, rating: undefined, pages: undefined, finished: undefined },
    ])
  })

  it('keeps a genre in her own words until she chooses another', async () => {
    const form = open({ ...garden, genre: 'other', customGenre: 'Krimi' })
    const genre = field(form, 'Genre').element as unknown as HTMLSelectElement
    expect(genre.selectedOptions[0]?.text).toBe('Krimi')
    expect(await save(form)).toStrictEqual([{}])

    await field(form, 'Genre').setValue('novel')
    expect((await save(form)).at(-1)).toStrictEqual({ genre: 'novel', customGenre: undefined })
  })
})

describe('every field', () => {
  it.each<[string, (form: Form) => Promise<unknown>, Partial<StoredBook>]>([
    ['title', (form) => field(form, 'Titel').setValue('Ny'), { title: 'Ny' }],
    ['author', (form) => field(form, 'Forfatter').setValue('Ny'), { author: 'Ny' }],
    ['country', (form) => field(form, 'Land').setValue('Norge'), { country: 'Norge' }],
    ['gender', (form) => field(form, 'Køn').setValue('woman'), { authorGender: 'woman' }],
    ['color', (form) => form.get('[aria-label="Petrol"]').trigger('click'), { color: '#1f5c57' }],
    ['own color', (form) => form.get('[aria-label="Vælg din egen farve"]').setValue('#123456'), { color: '#123456' }],
    ['motif', (form) => form.get('[aria-label="Hus"]').trigger('click'), { motif: 'house' }],
    ['rating', (form) => form.get('input[type="radio"][value="2"]').setValue(), { rating: 2 }],
    ['favorite', (form) => toggle(form, 'Favorit'), { isFavorite: true }],
    ['audiobook', (form) => toggle(form, 'Lydbog'), { isAudiobook: true }],
    ['book club', (form) => toggle(form, 'Bogklub'), { isBookClub: true }],
    ['pages', (form) => field(form, 'Antal sider').setValue('99'), { pages: 99 }],
    ['genre', (form) => field(form, 'Genre').setValue('drama'), { genre: 'drama' }],
    ['status', (form) => field(form, 'Status').setValue('reading'), { status: 'reading' }],
    ['started', (form) => field(form, 'Startet').setValue('2026-01-03'), { started: '2026-01-03' }],
    ['finished', (form) => field(form, 'Færdig').setValue('2026-02-11'), { finished: '2026-02-11' }],
    ['only the year', (form) => press(form, 'Jeg kender kun årstallet'), { finished: '2026' }],
    ['summary', (form) => field(form, 'Resume').setValue(' Ny '), { summary: 'Ny' }],
    ['review', (form) => field(form, 'Anmeldelse').setValue('Ny'), { review: 'Ny' }],
  ])('%s is saved alone, and comes back after leaving', async (_, change, expected) => {
    const form = open(garden)
    await change(form)
    const [isDirty, draft] = leave(form)
    expect(isDirty).toBe(true)
    expect(await save(open(garden, draft))).toStrictEqual([expected])
    expect(await save(form)).toStrictEqual([expected])
  })

  it('has the page she has come to while she is reading', async () => {
    const form = open({ ...garden, status: 'reading' })
    await field(form, 'Nuværende side').setValue('40')
    expect(await save(form)).toStrictEqual([{ currentPage: 40 }])
  })
})

describe('dates', () => {
  it('has today as the finish date when the book becomes read', async () => {
    const form = open({ id: 'fyret', title: 'Fyret', status: 'reading', started: '2026-12-01' })
    await field(form, 'Status').setValue('read')
    expect(valueOf(form, 'Færdig')).toBe(today)
    expect(await save(form)).toStrictEqual([{ status: 'read', finished: today }])
  })

  it('can be only a year, which must be there', async () => {
    const form = open({ ...garden, started: '' })
    await press(form, 'Jeg kender kun årstallet')
    expect(valueOf(form, 'Færdig')).toBe('2026')
    await field(form, 'Færdig').setValue('')
    expect(await save(form)).toEqual([])
    expect(errors(form)).toEqual(['Skriv årstallet med fire tal, fx 2025.'])

    await field(form, 'Færdig').setValue('2025')
    expect(errors(form)).toEqual([])
    expect(await save(form)).toStrictEqual([{ finished: '2025' }])

    // Another year than that of the date, which therefore does not come back.
    await press(form, 'Skriv hele datoen')
    expect(valueOf(form, 'Færdig')).toBe('')
  })

  it('are not disturbed by the button for the year', async () => {
    const form = open()
    await field(form, 'Status').setValue('read')
    const button = form.findAll('button').find(isLabelled('Jeg kender kun årstallet'))?.element
    // Otherwise the field is left first, and an error that shows up moves the button away from the pointer.
    const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true })
    button?.dispatchEvent(down)
    expect(down.defaultPrevented).toBe(true)

    await press(form, 'Jeg kender kun årstallet')
    await writeHalf(form, 'Startet')
    await press(form, 'Skriv hele datoen')
    expect(valueOf(form, 'Startet')).toBe('')
    expect(await save(form)).toEqual([])
  })

  it('come back when only the year was chosen by mistake', async () => {
    const form = open(garden)
    await press(form, 'Jeg kender kun årstallet')
    await press(form, 'Skriv hele datoen')
    expect(valueOf(form, 'Færdig')).toBe('2026-02-10')
    expect(await save(form)).toStrictEqual([{}])
  })

  it('tell in words when only the year of the start is known', async () => {
    const form = open({ ...garden, started: '2026' })
    const hint = form.get(`[id="${field(form, 'Startet').attributes('aria-describedby') ?? ''}"]`)
    expect(hint.text()).toBe('Startet i 2026')
    await field(form, 'Færdig').setValue('2025-12-31')
    expect(await save(form)).toEqual([])
    expect(errors(form)).toEqual(['Ups! Du blev færdig, før du fik begyndt.'])
  })

  it('cannot be finished before it was started', async () => {
    const form = open(garden)
    await field(form, 'Færdig').setValue('2025-12-31')
    expect(await save(form)).toEqual([])
    expect(errors(form)).toEqual(['Ups! Du blev færdig, før du fik begyndt.'])
  })

  it('are removed when the book is only wished for, but not before it is saved', async () => {
    const form = open(garden)
    await field(form, 'Status').setValue('want')
    await field(form, 'Status').setValue('read')
    expect(valueOf(form, 'Færdig')).toBe('2026-02-10')
    await field(form, 'Status').setValue('want')
    expect(await save(form)).toStrictEqual([{ status: 'want', started: undefined, finished: undefined }])
  })

  it('stops a date that is only half written, which the browser gives as empty', async () => {
    const form = open(garden)
    await writeHalf(form, 'Færdig')
    expect(await save(form)).toEqual([])
    expect(errors(form)).toEqual(['Skriv hele datoen, eller ryd feltet.'])
  })
})

describe('dates she has not chosen', () => {
  it('do not take the place of a year that the form cannot show', async () => {
    const form = open({ ...garden, started: '2026' })
    await field(form, 'Status').setValue('reading')
    expect(await save(form)).toStrictEqual([{ status: 'reading' }])
  })

  it('go away again with the status that brought them, unless she has written them herself', async () => {
    const form = open({ id: 'fyret', title: 'Fyret', status: 'read' })
    await field(form, 'Status').setValue('reading')
    expect(valueOf(form, 'Startet')).toBe(today)
    await field(form, 'Status').setValue('read')
    await field(form, 'Status').setValue('want')
    await field(form, 'Status').setValue('read')
    expect(await save(form)).toStrictEqual([{}])

    await field(form, 'Status').setValue('reading')
    await field(form, 'Startet').setValue('2026-12-01')
    await field(form, 'Status').setValue('want')
    expect(valueOf(form, 'Startet')).toBe('2026-12-01')
  })

  it.each([undefined, garden])('are the last whole ones after leaving in the middle of writing', async (book) => {
    const form = open(book)
    await field(form, 'Titel').setValue('Haven')
    await field(form, 'Status').setValue('read')
    await field(form, 'Startet').setValue('2026-04-04')
    await field(form, 'Færdig').setValue('2026-05-05')
    await writeHalf(form, 'Startet')
    await writeHalf(form, 'Færdig')
    const again = open(book, leave(form)[1])
    expect((await save(again))[0]).toMatchObject({ started: '2026-04-04', finished: '2026-05-05' })
  })

  it('are gone when she has removed one part after another, which the browser only tells of the first time', async () => {
    const removeParts = async (form: Form) => {
      await writeHalf(form, 'Færdig')
      Object.defineProperty(field(form, 'Færdig').element, 'validity', { value: { badInput: false } })
    }
    const left = open(garden)
    await removeParts(left)
    const [isDirty, draft] = leave(left)
    expect(isDirty).toBe(true)
    expect(await save(open(garden, draft))).toStrictEqual([{ finished: undefined }])

    const switched = open(garden)
    await removeParts(switched)
    await press(switched, 'Jeg kender kun årstallet')
    expect(valueOf(switched, 'Færdig')).toBe('')
  })

  it('count as a change when only half of one is written', async () => {
    const form = open(garden)
    await writeHalf(form, 'Startet')
    const [isDirty, draft] = leave(form)
    expect(isDirty).toBe(true)
    expect(await save(open(garden, draft))).toStrictEqual([{}])
  })

  it('go away with the status also after leaving and coming back', async () => {
    const form = open({ id: 'fyret', title: 'Fyret', status: 'reading', started: '2026-12-01' })
    await field(form, 'Status').setValue('read')
    const again = open({ id: 'fyret', title: 'Fyret', status: 'reading', started: '2026-12-01' }, leave(form)[1])
    await field(again, 'Status').setValue('reading')
    expect(valueOf(again, 'Færdig')).toBe('')
    expect(await save(again)).toStrictEqual([{}])
  })

  it('are never saved without standing in the field', async () => {
    const form = open({ id: 'fyret', title: 'Fyret', status: 'reading' })
    await field(form, 'Status').setValue('read')
    await field(form, 'Færdig').setValue('')
    expect(await save(form)).toStrictEqual([{ status: 'read' }])
  })

  it('leave the start of a new book empty when she only knows the year', async () => {
    const form = open()
    await field(form, 'Titel').setValue('Fyret')
    await field(form, 'Status').setValue('read')
    await press(form, 'Jeg kender kun årstallet')
    expect(await save(form)).toStrictEqual([{ title: 'Fyret', status: 'read', finished: '2026' }])
  })

  it('are not taken as empty after looking at another status in the middle of writing one', async () => {
    const form = open(garden)
    await writeHalf(form, 'Færdig')
    await field(form, 'Status').setValue('want')
    await field(form, 'Status').setValue('reading')
    expect(await save(form)).toEqual([])
    expect(errors(form)).toEqual(['Skriv hele datoen, eller ryd feltet.'])
  })
})

describe('what cannot be saved is told and never changed', () => {
  it.each([
    ['312,5', 'Skriv et helt tal, fx 320.'],
    ['-3', 'Skriv et helt tal, fx 320.'],
    ['abc', 'Skriv et helt tal, fx 320.'],
    ['100001', 'Antal sider må højst være 100.000.'],
  ])('%s pages', async (typed, message) => {
    const form = open(garden)
    await field(form, 'Antal sider').setValue(typed)
    expect(await save(form)).toEqual([])
    expect(errors(form)).toEqual([message])
    expect(valueOf(form, 'Antal sider')).toBe(typed)
  })

  it('shows the field again when what is wrong stands in one that was hidden', async () => {
    const form = open({ id: 'fyret', title: 'Fyret', status: 'reading' })
    await field(form, 'Nuværende side').setValue('abc')
    await field(form, 'Status').setValue('read')
    expect(await save(form)).toEqual([])
    expect(valueOf(form, 'Nuværende side')).toBe('abc')
    expect(errors(form)).toEqual(['Skriv et helt tal, fx 320.'])
  })

  it('puts the keyboard in the first field that is wrong, whichever it is', async () => {
    const long = 'a'.repeat(20_001)
    const wrong = [
      ['Titel', ''],
      ['Forfatter', long],
      ['Land', long],
      ['Antal sider', 'abc'],
      ['Nuværende side', 'abc'],
      ['Startet', '0202-03-14'],
      ['Færdig', '0202-03-14'],
      ['Resume', long],
      ['Anmeldelse', long],
    ] as const
    const form = mount(BookForm, {
      props: { book: { ...garden, status: 'reading', started: '' }, today, dogEarCount: 0 },
      attachTo: document.body,
    })
    for (const [label, value] of wrong) await field(form, label).setValue(value)
    for (const [index, [label]] of wrong.entries()) {
      await form.get('form').trigger('submit')
      expect(form.findAll('[role="alert"]')).toHaveLength(wrong.length - index)
      expect(document.activeElement).toBe(field(form, label).element)
      await field(form, label).setValue(label === 'Titel' ? 'Haven' : '')
    }
    form.unmount()
  })

  it('counts an emoji as two characters, as the database does', async () => {
    const form = open(garden)
    await field(form, 'Titel').setValue('📚'.repeat(250))
    expect(await save(form)).toHaveLength(1)
    await field(form, 'Titel').setValue(`${'📚'.repeat(250)}!`)
    await field(form, 'Anmeldelse').setValue('a'.repeat(20_001))
    expect(await save(form)).toHaveLength(1)
    expect(errors(form)).toEqual([
      'Titel må højst fylde 500 tegn. Du har skrevet 501.',
      'Anmeldelse må højst fylde 20.000 tegn. Du har skrevet 20.001.',
    ])
  })
})

describe('another device', () => {
  const fyret: StoredBook = { id: 'fyret', title: 'Fyret', status: 'reading', started: '2026-12-01' }

  it('does not change what stands in the form, and what it wrote in other fields is left alone', async () => {
    const form = open(garden)
    await field(form, 'Titel').setValue('Min titel')
    await form.setProps({ book: { ...garden, title: 'En anden titel', author: 'Otto Falk', finished: '2025' } })
    expect(valueOf(form, 'Forfatter')).toBe('Ida Lund')
    expect(await save(form)).toStrictEqual([{ title: 'Min titel' }])
  })

  it('cannot take her date away by making the book a wish', async () => {
    const form = open(fyret)
    await field(form, 'Færdig').setValue('2026-12-01')
    await form.setProps({ book: { id: 'fyret', title: 'Fyret', status: 'want' } })
    expect(await save(form)).toStrictEqual([{ status: 'reading', finished: '2026-12-01' }])
  })

  it('keeps the status and the finish date it has stored when she only corrects the start', async () => {
    const form = open(fyret)
    await field(form, 'Startet').setValue('2026-12-03')
    await form.setProps({ book: { ...fyret, status: 'read', finished: '2026-12-20' } })
    expect(await save(form)).toStrictEqual([{ started: '2026-12-03' }])
  })

  it('has stored a date, which stays when she has only chosen the same status', async () => {
    const form = open(fyret)
    await field(form, 'Status').setValue('read')
    await form.setProps({ book: { ...fyret, status: 'read', finished: '2026-12-20' } })
    expect(await save(form)).toStrictEqual([{}])

    const wish: StoredBook = { id: 'wish', title: 'Tågen', status: 'want' }
    const wished = open(wish)
    await field(wished, 'Status').setValue('reading')
    await wished.setProps({ book: { ...wish, status: 'reading', started: '2026-12-20' } })
    expect(await save(wished)).toStrictEqual([{}])
  })

  it('has the last word where she has changed her mind', async () => {
    const form = open(fyret)
    await field(form, 'Status').setValue('read')
    await field(form, 'Titel').setValue('Noget andet')
    // In the middle of it, so the form must not take this for something she has changed.
    await form.setProps({ book: { ...fyret, title: 'Fyret ved havet', status: 'read', finished: '2026-12-20' } })
    await field(form, 'Status').setValue('reading')
    await field(form, 'Titel').setValue('Fyret')
    expect(await save(form)).toStrictEqual([{}])
  })

  it('cannot turn the form into a new book by deleting the one she is editing', async () => {
    const form = open(garden)
    await field(form, 'Anmeldelse').setValue('Endnu bedre.')
    await field(form, 'Forfatter').setValue('')
    await form.setProps({ book: undefined })
    expect(form.find('[aria-label="Slet bogen"]').exists()).toBe(true)
    expect(await save(form)).toStrictEqual([{ author: undefined, review: 'Endnu bedre.' }])
  })
})

describe('a book that is missing for a while', () => {
  it('is picked up again when it comes back, so what she empties is removed', async () => {
    const first = open(garden)
    await field(first, 'Forfatter').setValue('Ida')
    const form = open(undefined, leave(first)[1])
    await field(form, 'Forfatter').setValue('')
    await form.setProps({ book: garden })
    expect(await save(form)).toStrictEqual([{ author: undefined }])
  })

  it('never takes the place of a new one', async () => {
    const form = open()
    await form.setProps({ book: garden })
    expect(form.find('[aria-label="Slet bogen"]').exists()).toBe(false)
  })
})

describe('leaving without saving', () => {
  it('gives the page what it needs to bring everything back', async () => {
    const form = open(garden)
    await field(form, 'Anmeldelse').setValue('Endnu bedre.')
    await field(form, 'Antal sider').setValue('abc')
    const [isDirty, draft] = leave(form)
    expect(isDirty).toBe(true)

    // Meanwhile the author was corrected on another device, which is no change of hers.
    const again = open({ ...garden, author: 'Otto Falk' }, draft)
    expect(valueOf(again, 'Antal sider')).toBe('abc')
    await field(again, 'Antal sider').setValue('312')
    expect(leave(again)[0]).toBe(true)
    expect(await save(again)).toStrictEqual([{ review: 'Endnu bedre.' }])
  })
})

describe('deleting', () => {
  it('asks first, and tells that the dog-ears go too', async () => {
    const form = open(garden)
    await form.setProps({ dogEarCount: 2 })
    const askAndAnswer = async (answer: string) => {
      await form.get('[aria-label="Slet bogen"]').trigger('click')
      const question = form.get('[role="alertdialog"]').text()
      await press(form, answer)
      return question
    }
    expect(await askAndAnswer('Behold')).toContain('Vil du slette “Haven bag muren”?')
    expect(form.emitted('remove')).toBeUndefined()
    expect(form.find('[role="alertdialog"]').exists()).toBe(false)
    expect(await askAndAnswer('Ja, slet')).toContain('Så forsvinder bogen fra reolen og tager sine 2 æselører med sig.')
    expect(form.emitted('remove')).toHaveLength(1)
  })
})

describe('the example in the gallery, which pages follow', () => {
  it('never mixes two books, and keeps what is written in both', async () => {
    const page = mount(ComponentGallery, { global: { plugins: [router] } })
    const dialog = () => page.getComponent(AppDialog)
    const titleIn = () => field(dialog(), 'Titel')

    await press(page, 'Tilføj bog')
    await titleIn().setValue('Ny bog')
    await press(dialog(), 'Annullér')
    await press(page, 'Redigér bog')
    await titleIn().setValue('Rettet bog')
    // The message about the new book is still there, now in the dialog of the other one.
    await press(dialog(), 'Fortryd')
    expect(dialog().get('h2').text()).toBe('Tilføj bog')
    expect(titleIn().element.value).toBe('Ny bog')
    await press(dialog(), 'Fortryd')
    expect(dialog().get('h2').text()).toBe('Redigér bog')
    expect(titleIn().element.value).toBe('Rettet bog')
    page.unmount()
  })
})

describe('AppDialog', () => {
  it('starts in the first field and says when it is closed, but not when the page takes it away', async () => {
    const dialog = mount(AppDialog, {
      props: { title: 'Tilføj bog' },
      slots: { default: '<input name="first">' },
      attachTo: document.body,
    })
    await nextTick()
    expect(document.activeElement?.getAttribute('name')).toBe('first')
    // Beside the dialog, where a click must not lose anything.
    await dialog.get('dialog').trigger('click')
    expect(dialog.emitted('close')).toBeUndefined()
    await dialog.get('[aria-label="Tilbage"]').trigger('click')
    expect(dialog.emitted('close')).toHaveLength(1)

    const onClose = vi.fn()
    mount(AppDialog, { props: { title: 'Tilføj bog', onClose } }).unmount()
    expect(onClose).not.toHaveBeenCalled()
  })
})
