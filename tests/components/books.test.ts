import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import BookCover from '../../src/components/molecules/BookCover.vue'
import ConfirmDialog from '../../src/components/molecules/ConfirmDialog.vue'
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

const garden: Book = {
  id: 'garden',
  title: 'Haven bag muren',
  author: 'Ida Lund',
  status: 'read',
  finished: '2026-02-10',
  rating: 4,
}
const reading = (book: Partial<Reading>): Reading => ({ ...garden, rereadNumber: 0, ...book })

describe('BookCover', () => {
  it('gives the heart without opening the book, and says only which book', async () => {
    const cover = mount(BookCover, { props: { book: garden } })
    const heart = cover.get('[aria-pressed]')
    // A button in a button cannot be used with the keyboard, and browsers take it apart.
    expect(heart.element.parentElement?.closest('button')).toBeNull()

    await heart.trigger('click')
    expect(cover.emitted('toggleFavorite')).toEqual([['garden']])
    expect(cover.emitted('open')).toBeUndefined()

    await cover.get('.cover').trigger('click')
    expect(cover.emitted('open')).toEqual([['garden']])
    expect(cover.emitted('toggleFavorite')).toHaveLength(1)
  })

  it('has no heart to give on a book that is only wished for, but one it has can be taken away', async () => {
    const cover = mount(BookCover, { props: { book: { ...garden, status: 'want' } } })
    expect(cover.find('[aria-pressed]').exists()).toBe(false)
    await cover.setProps({ book: { ...garden, status: 'want', isFavorite: true } })
    expect(cover.get('[aria-pressed]').attributes('aria-pressed')).toBe('true')
  })
})

describe('what a cover shows', () => {
  const ribbon = (book: Partial<Book>, showReading?: boolean) => {
    const cover = mount(BookCover, { props: { book: { ...garden, ...book }, showReading } })
    return Object.values(texts.ribbon).filter((label) => cover.text().includes(label))
  }

  it('has a ribbon for the book club, which says so when the club is reading the book now', () => {
    expect(ribbon({ isBookClub: true })).toEqual([texts.ribbon.club])
    expect(ribbon({ isBookClub: true, status: 'reading' })).toEqual([texts.ribbon.both])
    expect(ribbon({})).toEqual([])
  })

  it('has a ribbon on a book that is being read only where that is asked for', () => {
    expect(ribbon({ status: 'reading' }, true)).toEqual([texts.ribbon.reading])
    expect(ribbon({ status: 'reading' })).toEqual([])
    expect(ribbon({ status: 'read' }, true)).toEqual([])
  })

  it('has the stars, also read aloud, and none on a book without', async () => {
    const cover = mount(BookCover, { props: { book: garden } })
    expect(cover.get('.stars').text()).toBe('★★★★★')
    expect(cover.get('.stars .missing').text()).toBe('★')
    expect(cover.get('.cover').text()).toContain(rating.outOfFive(4))
    await cover.setProps({ book: { ...garden, rating: 0 } })
    expect(cover.text()).not.toContain('★')
  })
})

describe('SpineShelf', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('opens the book that is clicked', async () => {
    const shelf = mount(SpineShelf, { props: { books: [reading({}), reading({ id: 'other' })], year: 2026 } })
    await shelf.findAll('.book-spine').at(1)?.trigger('click')
    expect(shelf.emitted('open')).toEqual([['other']])
  })

  it('starts from the newest book again when the year changes', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    const shelf = mount(SpineShelf, { props: { books: [reading({})], year: 2026 } })
    const list = shelf.get('.shelf').element
    list.scrollLeft = 400
    await shelf.setProps({ year: 2025 })
    expect(list.scrollLeft).toBe(0)
  })

  const spines = (books: Reading[]) =>
    mount(SpineShelf, { props: { books, year: 2026 } })
      .findAll('button[title]')
      .map((spine) => spine.attributes('aria-label'))
      .filter((label) => label?.includes(' af '))

  it('has the newest 300 of the books that are read or being read', () => {
    const many = Array.from({ length: 310 }, (_, index) =>
      reading({ id: `b${index}`, title: `Bog ${index}`, finished: `${1700 + index}-01-01` }),
    )
    const shown = spines([...many, reading({ id: 'wish', status: 'want' })])
    expect(shown).toHaveLength(300)
    expect(shown[0]).toBe('Bog 309 af Ida Lund, Læst')
    expect(shown.at(-1)).toBe('Bog 10 af Ida Lund, Læst')
  })

  it('has a book that is being read again once, as it is now', () => {
    const again: Book = { ...garden, status: 'reading', previousReads: [{ started: '', finished: '2026-02-10' }] }
    expect(spines(booksInYear([again], 2026))).toEqual(['Haven bag muren af Ida Lund, Læser nu, genlæst'])
  })

  it('says where the first book will stand when it is empty', () => {
    expect(mount(SpineShelf, { props: { books: [], year: 2026 } }).text()).toBe(texts.spines.first)
  })
})

/** The heart is given, and the book stays closed. The cover opens it. */
async function expectHeartAndCover(shelf: VueWrapper) {
  await shelf.get('[aria-pressed]').trigger('click')
  expect(shelf.emitted('toggleFavorite')).toEqual([['garden']])
  expect(shelf.emitted('open')).toBeUndefined()
  await shelf.get('.cover').trigger('click')
  expect(shelf.emitted('open')).toEqual([['garden']])
}

describe('BookShelf', () => {
  it('gives the heart without opening the book', async () => {
    await expectHeartAndCover(mount(BookShelf, { props: { title: 'Læst', books: [reading({})] } }))
  })

  it('says when a book was read, and when it was read again', () => {
    const books = [reading({ rereadNumber: 1 }), reading({ finished: '2025-01-05' })]
    const text = mount(BookShelf, { props: { title: 'Bøger', books } }).text()
    expect(text).toContain(`Genlæst ${formatDate('2026-02-10')}`)
    expect(text).toContain(`Læst ${formatDate('2025-01-05')}`)
  })

  it('counts one book as one', async () => {
    const shelf = mount(BookShelf, { props: { title: 'Læst', books: [reading({})] } })
    expect(shelf.get('h2').text()).toBe('Læst 1 bog')
    await shelf.setProps({ books: [reading({}), reading({ id: 'other' })] })
    expect(shelf.get('h2').text()).toBe('Læst 2 bøger')
  })

  it('puts the books under the year they were read in, also those without a date', () => {
    const books = [reading({}), reading({ id: 'b', finished: '2025' }), reading({ id: 'c', finished: '' })]
    const shelf = mount(BookShelf, { props: { title: 'Læst', books, groupByYear: true } })
    expect(shelf.findAll('h3').map((heading) => heading.text())).toEqual([
      '2026 1 bog',
      '2025 1 bog',
      `${texts.years.noDate} 1 bog`,
    ])
  })
})

it('CurrentlyReading gives the heart without opening the book', async () => {
  await expectHeartAndCover(mount(CurrentlyReading, { props: { books: [reading({ status: 'reading' })] } }))
})

it('CurrentlyReading leaves out how far it is when the number of pages is unknown', async () => {
  const shelf = mount(CurrentlyReading, {
    props: { books: [reading({ status: 'reading', pages: 0, currentPage: 40 })] },
  })
  expect(shelf.find('[role="progressbar"]').exists()).toBe(false)
  expect(shelf.text()).not.toContain('%')
  await shelf.setProps({ books: [reading({ status: 'reading', pages: 320, currentPage: 80 })] })
  expect(shelf.text()).toContain('25 %')
  expect(shelf.text()).toContain('Side 80 af 320')
})

it('YearPicker has something to choose between from the second year on', async () => {
  const picker = mount(YearPicker, { props: { years: [2026], modelValue: 2026 } })
  expect(picker.find('button').exists()).toBe(false)
  await picker.setProps({ years: [2026, 2025] })
  expect(picker.get('[aria-current]').text()).toBe('2026')
  await picker.findAll('button').at(-1)?.trigger('click')
  expect(picker.emitted('update:modelValue')).toEqual([['all']])
})

describe('ConfirmDialog', () => {
  const props = { title: 'Slet?', message: 'Så er den væk.', confirmLabel: 'Ja, slet', cancelLabel: 'Behold' }
  const buttons = () => {
    const dialog = mount(ConfirmDialog, { attachTo: document.body, props })
    const [cancel, confirm] = dialog.findAll('button')
    if (!cancel || !confirm) throw new Error('A button is missing')
    return { dialog, cancel, confirm }
  }

  it('confirms only with the button that says so', async () => {
    const { dialog, confirm } = buttons()
    afterReading()
    expect(confirm.text()).toBe('Ja, slet')
    await confirm.trigger('click')
    expect(dialog.emitted('confirm')).toHaveLength(1)
    expect(dialog.emitted('cancel')).toBeUndefined()
  })

  it('confirms before the click is over, as a browser only opens a window from a click', () => {
    const { dialog, confirm } = buttons()
    afterReading()
    // A browser tells later that the dialog is closed.
    vi.spyOn(HTMLDialogElement.prototype, 'close').mockImplementationOnce(() => {})
    confirm.element.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(dialog.emitted('confirm')).toHaveLength(1)
  })

  it('takes no yes from the second half of a double click, and stays open', async () => {
    const { dialog, confirm } = buttons()
    const close = vi.spyOn(HTMLDialogElement.prototype, 'close')
    later(300)
    await confirm.trigger('click')
    expect(dialog.emitted()).not.toHaveProperty('confirm')
    expect(dialog.emitted()).not.toHaveProperty('cancel')
    expect(close).not.toHaveBeenCalled()
    close.mockRestore()
    // Not a button that cannot be used: a screen reader could pass it by.
    expect(confirm.attributes('disabled')).toBeUndefined()
    later(300)
    await confirm.trigger('click')
    expect(dialog.emitted('confirm')).toHaveLength(1)
  })

  it('makes the cautious choice the prominent one when it is asked to, and starts the keyboard there', () => {
    const variants = (prominent?: 'confirm' | 'cancel') =>
      mount(ConfirmDialog, { props: { ...props, ...(prominent && { prominent }) } })
        .findAll('button')
        .map((button) => [button.classes('primary'), button.attributes('autofocus') !== undefined])
    expect(variants()).toEqual([
      [false, true],
      [true, false],
    ])
    expect(variants('cancel')).toEqual([
      [true, true],
      [false, false],
    ])
  })

  it('cancels with the other button', async () => {
    const { dialog, cancel } = buttons()
    await cancel.trigger('click')
    expect(dialog.emitted('cancel')).toHaveLength(1)
    expect(dialog.emitted('confirm')).toBeUndefined()
  })
})
