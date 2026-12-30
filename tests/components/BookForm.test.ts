import { mount, type VueWrapper } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import AppDialog from '../../src/components/organisms/AppDialog.vue'
import BookForm from '../../src/components/organisms/BookForm.vue'
import type { BookDraft } from '../../src/logic/bookForm'
import type { StoredBook } from '../../src/logic/types'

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
function field(form: VueWrapper, label: string) {
  const id = form.findAll('label').find(isLabelled(label))?.attributes('for') ?? ''
  return form.get<HTMLInputElement>(`[id="${id}"]`)
}
const valueOf = (form: Form, label: string) => field(form, label).element.value
const press = (form: Form, label: string) => form.findAll('button').find(isLabelled(label))?.trigger('click')
/** Everything that was saved, one entry for each time. */
async function save(form: Form) {
  await form.get('form').trigger('submit')
  return form.emitted<[Partial<StoredBook>]>('save')?.map(([changes]) => changes) ?? []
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
    // The pages were set aside at import. A year in started and half a page cannot stand in the fields.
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

    await press(form, 'Skriv hele datoen')
    expect(valueOf(form, 'Færdig')).toBe('')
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
    const { element } = field(form, 'Færdig')
    await field(form, 'Færdig').setValue('')
    Object.defineProperty(element, 'validity', { value: { badInput: true } })
    expect(await save(form)).toEqual([])
    expect(errors(form)).toEqual(['Skriv hele datoen, eller ryd feltet.'])
  })
})

describe('dates she has not chosen', () => {
  const half = { value: { badInput: true }, configurable: true }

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

  it('are not left empty after leaving in the middle of writing one', async () => {
    const form = open(garden)
    await field(form, 'Færdig').setValue('')
    Object.defineProperty(field(form, 'Færdig').element, 'validity', half)
    const [isDirty, draft] = leave(form)
    expect(isDirty).toBe(true)
    expect(await save(open(garden, draft))).toStrictEqual([{}])
  })

  it('are not taken as empty after looking at another status in the middle of writing one', async () => {
    const form = open(garden)
    await field(form, 'Færdig').setValue('')
    Object.defineProperty(field(form, 'Færdig').element, 'validity', half)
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
  it('changes what she has not touched, and nothing she has written', async () => {
    const form = open(garden)
    await field(form, 'Titel').setValue('Min titel')
    await form.setProps({ book: { ...garden, title: 'En anden titel', author: 'Otto Falk', finished: '2025' } })
    expect(valueOf(form, 'Forfatter')).toBe('Otto Falk')
    expect(valueOf(form, 'Færdig')).toBe('2025')
    expect(await save(form)).toStrictEqual([{ title: 'Min titel' }])
  })

  it('cannot turn the form into a new book by deleting the one she is editing', async () => {
    const form = open(garden)
    await field(form, 'Anmeldelse').setValue('Endnu bedre.')
    await form.setProps({ book: undefined })
    expect(await save(form)).toStrictEqual([{ review: 'Endnu bedre.' }])
  })
})

describe('leaving without saving', () => {
  it('gives the page what it needs to bring everything back', async () => {
    const form = open(garden)
    await field(form, 'Anmeldelse').setValue('Endnu bedre.')
    await field(form, 'Antal sider').setValue('abc')
    const [isDirty, draft] = leave(form)
    expect(isDirty).toBe(true)

    // Meanwhile the author was corrected on another device.
    const again = open({ ...garden, author: 'Otto Falk' }, draft)
    expect(valueOf(again, 'Forfatter')).toBe('Otto Falk')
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
