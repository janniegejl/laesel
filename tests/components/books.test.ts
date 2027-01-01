import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import BookCover from '../../src/components/molecules/BookCover.vue'
import ConfirmDialog from '../../src/components/molecules/ConfirmDialog.vue'
import MiniCover from '../../src/components/molecules/MiniCover.vue'
import AppDialog from '../../src/components/organisms/AppDialog.vue'
import YearPicker from '../../src/components/molecules/YearPicker.vue'
import BookShelf from '../../src/components/organisms/BookShelf.vue'
import CurrentlyReading from '../../src/components/organisms/CurrentlyReading.vue'
import SpineShelf from '../../src/components/organisms/SpineShelf.vue'
import { formatDate } from '../../src/logic/dates'
import type { Book } from '../../src/logic/types'
import { booksInYear, type Reading } from '../../src/logic/years'
import { bookshelf as texts } from '../../src/texts/bookshelf'
import { rating } from '../../src/texts/rating'
import { afterReading, later } from './clock'
import { get, has, namesOf, press } from './user'

enableAutoUnmount(afterEach)

const garden: Book = {
  id: 'garden',
  title: 'Haven bag muren',
  author: 'Ida Lund',
  status: 'read',
  finished: '2026-02-10',
  rating: 4,
}
const reading = (book: Partial<Reading>): Reading => ({ ...garden, rereadNumber: 0, ...book })

describe('a cover', () => {
  const heart = texts.book.heart(garden.title)

  it('has no heart to give on a book that is only wished for, but one it has can be taken away', async () => {
    const cover = mount(BookCover, { props: { book: { ...garden, status: 'want' } } })
    expect(has(cover, 'button', heart)).toBe(false)
    await cover.setProps({ book: { ...garden, status: 'want', isFavorite: true } })
    expect(get(cover, 'button', heart).attributes('aria-pressed')).toBe('true')
  })

  it('is read aloud with the stars she has given it', () => {
    const cover = (book: Partial<Book>) =>
      namesOf(mount(BookCover, { props: { book: { ...garden, ...book } } }), 'button')
    expect(cover({ rating: 4 }).join('|')).toContain(rating.outOfFive(4))
    expect(cover({ rating: 0 }).join('|')).not.toContain(rating.outOfFive(0))
  })

  it('says when it is a book for the club, and when the club is reading it now', () => {
    const shows = (book: Partial<Book>, ribbon: string) =>
      mount(BookCover, { props: { book: { ...garden, ...book } } })
        .text()
        .includes(ribbon)
    expect(shows({ isBookClub: true }, texts.ribbon.club)).toBe(true)
    expect(shows({ isBookClub: true, status: 'reading' }, texts.ribbon.both)).toBe(true)
    expect(shows({}, texts.ribbon.club)).toBe(false)
  })
})

describe('the shelf at the top', () => {
  afterEach(() => vi.unstubAllGlobals())
  const show = (books: Reading[]) => mount(SpineShelf, { props: { books, year: 2026 } })
  const titlesOn = (shelf: ReturnType<typeof show>) =>
    shelf.findAll('li button').map((spine) => spine.attributes('title'))

  it('opens the book that is clicked', async () => {
    const shelf = show([reading({}), reading({ id: 'other', title: 'Fyret' })])
    await shelf.get('[title="Fyret"]').trigger('click')
    expect(shelf.emitted('open')).toEqual([['other']])
  })

  it('starts from the newest book again when the year changes', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    const shelf = show([reading({})])
    const list = shelf.get('ul').element
    list.scrollLeft = 400
    await shelf.setProps({ year: 2025 })
    expect(list.scrollLeft).toBe(0)
  })

  it('has the newest first and not the oldest when there are very many, and none that is only wished for', () => {
    const many = Array.from({ length: 2000 }, (_, index) =>
      reading({ id: `b${index}`, title: `Bog ${index}`, finished: `${1000 + index}-01-01` }),
    )
    const shown = titlesOn(show([...many, reading({ id: 'wish', status: 'want' })]))
    expect(shown[0]).toBe('Bog 1999')
    expect(shown).not.toContain('Bog 0')
    expect(shown).not.toContain(garden.title)
  })

  it('has only read books, and one that is being read again stands once, from last time', () => {
    const again: Book = { ...garden, status: 'reading', previousReads: [{ started: '', finished: '2026-02-10' }] }
    const first: Book = { ...garden, id: 'first', title: 'Fyret', status: 'reading' }
    const shown = titlesOn(show(booksInYear([again, first], 2026)))
    expect(shown).toEqual([garden.title])
  })

  it('is read aloud with what the look of a spine tells: a favourite, and one that is read again', () => {
    const nameOf = (book: Partial<Reading>) => namesOf(show([reading(book)]), 'button').join('|')
    expect(nameOf({ isFavorite: true })).toContain(texts.book.favorite)
    expect(nameOf({ rereadNumber: 1 })).toContain(texts.book.reread)
    const plain = nameOf({})
    for (const mark of [texts.book.favorite, texts.book.reread]) expect(plain).not.toContain(mark)
  })
})

describe('her own picture of a cover', () => {
  const book: Book = { ...garden, coverPhoto: 'data:image/jpeg;base64,AAAA', showDrawnCover: true }

  it.each([BookCover, MiniCover])('is shown wherever the front of the book is', (cover) => {
    expect(mount(cover, { props: { book } }).find('img').attributes('src')).toBe(book.coverPhoto)
  })
})

describe('a dialog', () => {
  const beside = async (closesBeside: boolean) => {
    const closed = vi.spyOn(HTMLDialogElement.prototype, 'close').mockImplementation(() => {})
    const dialog = mount(AppDialog, { props: { title: 'Bog', closesBeside } })
    // The test page has no sizes, so every other point is beside the dialog.
    await dialog.find('dialog').trigger('pointerdown', { clientX: 5, clientY: 5 })
    await dialog.find('dialog').trigger('click', { clientX: 5, clientY: 5 })
    const times = closed.mock.calls.length
    closed.mockRestore()
    return times
  }

  it('is closed by a press beside it only where nothing she has written can be lost', async () => {
    expect(await beside(true)).toBe(1)
    expect(await beside(false)).toBe(0)
  })
})

describe('the books she has read', () => {
  it('have the day, also when it is a book read again', () => {
    const books = [reading({ rereadNumber: 1 }), reading({ finished: '2025-01-05' })]
    const shelf = mount(BookShelf, { props: { title: texts.status.read, books } })
    expect(shelf.text()).toContain(texts.book.finished(formatDate('2026-02-10'), true))
    expect(shelf.text()).toContain(texts.book.finished(formatDate('2025-01-05'), false))
  })

  it('stand under the year they were read in, also those without a date', () => {
    const books = [reading({}), reading({ id: 'b', finished: '2025' }), reading({ id: 'c', finished: '' })]
    const shelf = mount(BookShelf, { props: { title: texts.status.read, books, groupByYear: true } })
    for (const year of ['2026', '2025', texts.years.noDate]) {
      expect(has(shelf, 'heading', `${year} ${texts.books(1)}`)).toBe(true)
    }
  })
})

it('a book she is reading says how far she is, but not when the number of pages is unknown', async () => {
  const shelf = mount(CurrentlyReading, {
    props: { books: [reading({ status: 'reading', pages: 0, currentPage: 40 })] },
  })
  expect(namesOf(shelf, 'progress')).toEqual([])
  await shelf.setProps({ books: [reading({ status: 'reading', pages: 320, currentPage: 80 })] })
  expect(shelf.text()).toContain(texts.book.page(80, 320))
  // What a screen reader says of the bar.
  expect(get(shelf, 'progress', texts.book.progress(25)).attributes('aria-valuenow')).toBe('25')
})

it('there is something to choose between from the second year on', async () => {
  const picker = mount(YearPicker, { props: { years: [2026], modelValue: 2026 } })
  expect(namesOf(picker, 'button')).toEqual([])
  await picker.setProps({ years: [2026, 2025] })
  expect(get(picker, 'button', '2026').attributes('aria-current')).toBe('true')
  await press(picker, texts.years.all)
  expect(picker.emitted('update:modelValue')).toEqual([['all']])
})

describe('a question', () => {
  const YES = 'Ja, slet'
  const NO = 'Behold'
  const ask = () =>
    mount(ConfirmDialog, {
      attachTo: document.body,
      props: { title: 'Slet?', message: 'Så er den væk.', confirmLabel: YES, cancelLabel: NO },
    })

  it('has its yes only from the button that says so', async () => {
    const dialog = ask()
    await press(dialog, YES)
    expect(dialog.emitted('confirm')).toHaveLength(1)
    expect(dialog.emitted('cancel')).toBeUndefined()
  })

  it('starts the keyboard on the cautious answer', async () => {
    const dialog = ask()
    expect(get(dialog, 'button', NO).attributes('autofocus')).toBeDefined()
    expect(get(dialog, 'button', YES).attributes('autofocus')).toBeUndefined()
    await press(dialog, NO)
    expect(dialog.emitted('cancel')).toHaveLength(1)
    expect(dialog.emitted('confirm')).toBeUndefined()
  })

  it('has its yes before the click is over, as a browser only opens a window from a click', () => {
    const dialog = ask()
    afterReading()
    // A browser tells later that the dialog is closed.
    vi.spyOn(HTMLDialogElement.prototype, 'close').mockImplementationOnce(() => {})
    get(dialog, 'button', YES).element.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(dialog.emitted('confirm')).toHaveLength(1)
  })

  it('takes no yes from the second half of a double click, and stays open', async () => {
    const dialog = ask()
    later(300)
    await get(dialog, 'button', YES).trigger('click')
    expect(dialog.emitted()).not.toHaveProperty('confirm')
    expect(dialog.emitted()).not.toHaveProperty('cancel')
    // Not a button that cannot be used: a screen reader could pass it by.
    expect(get(dialog, 'button', YES).element.disabled).toBe(false)
    later(300)
    await get(dialog, 'button', YES).trigger('click')
    expect(dialog.emitted('confirm')).toHaveLength(1)
  })
})
