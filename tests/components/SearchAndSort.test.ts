import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import SearchAndSort from '../../src/components/molecules/SearchAndSort.vue'
import { bookshelf as texts } from '../../src/texts/bookshelf'

const { orders } = texts.sort

let page: VueWrapper | undefined
afterEach(() => page?.unmount())

function show(props: Partial<InstanceType<typeof SearchAndSort>['$props']> = {}) {
  const mounted = mount(SearchAndSort, {
    // The keyboard only moves between elements that are in the document.
    attachTo: document.body,
    props: {
      counts: { all: 1204, reading: 2, read: 1202, want: 0 },
      sortable: true,
      status: 'all' as const,
      query: '',
      order: 'date' as const,
      'onUpdate:status': (status) => mounted.setProps({ status }),
      'onUpdate:query': (query) => mounted.setProps({ query }),
      'onUpdate:order': (order) => mounted.setProps({ order }),
      ...props,
    },
  })
  page = mounted
  return mounted
}

const focused = () => document.activeElement?.textContent.trim()

/** What a browser does: a button that has the keyboard is clicked by Enter, unless the page takes the key itself. */
async function press(key: string) {
  const element = document.activeElement
  if (!(element instanceof HTMLElement)) throw new Error('Nothing has the keyboard')
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
  const isLeftToBrowser = element.dispatchEvent(event)
  if (isLeftToBrowser && key === 'Enter' && element instanceof HTMLButtonElement) element.click()
  await nextTick()
}

describe('the sort menu', () => {
  const sortButton = (mounted: VueWrapper) => mounted.get<HTMLElement>('[aria-haspopup="menu"]')

  async function openByKeyboard(mounted: VueWrapper) {
    sortButton(mounted).element.focus()
    await press('Enter')
    expect(sortButton(mounted).attributes('aria-expanded')).toBe('true')
  }

  it('is opened, moved about in and chosen from with the keyboard, which then is on the button again', async () => {
    const mounted = show({ order: 'title' })
    await openByKeyboard(mounted)
    // It begins on the order that is chosen now.
    expect(focused()).toBe(orders.title)

    await press('ArrowDown')
    expect(focused()).toBe(orders.author)
    await press('ArrowDown')
    await press('ArrowDown')
    expect(focused()).toBe(orders.date)
    await press('ArrowUp')
    expect(focused()).toBe(orders.favorite)

    await press('Enter')
    expect(mounted.emitted('update:order')).toEqual([['favorite']])
    expect(mounted.find('[role="menu"]').exists()).toBe(false)
    expect(document.activeElement).toBe(sortButton(mounted).element)
    expect(focused()).toBe(orders.favorite)
  })

  it('is closed by Escape without choosing, and the keyboard is on the button again', async () => {
    const mounted = show()
    await openByKeyboard(mounted)
    await press('ArrowDown')
    await press('Escape')
    expect(mounted.find('[role="menu"]').exists()).toBe(false)
    expect(document.activeElement).toBe(sortButton(mounted).element)
    expect(mounted.emitted('update:order')).toBeUndefined()
  })

  it('says which order is chosen', async () => {
    const mounted = show({ order: 'author' })
    await sortButton(mounted).trigger('click')
    expect(mounted.get('[role="menuitemradio"][aria-checked="true"]').text()).toBe(orders.author)
  })

  it('is closed by a click beside it', async () => {
    const mounted = show()
    await sortButton(mounted).trigger('click')
    document.body.click()
    await nextTick()
    expect(mounted.find('[role="menu"]').exists()).toBe(false)
  })

  it('is not there when there is nothing to sort', () => {
    expect(show({ sortable: false }).find('[aria-haspopup]').exists()).toBe(false)
  })
})

it('gives what is typed and the chosen filter to the page', async () => {
  const mounted = show()
  await mounted.get('input[type="search"]').setValue('lund')
  expect(mounted.emitted('update:query')).toEqual([['lund']])

  const read = mounted.findAll('button').find((button) => button.text().startsWith(texts.status.read))
  expect(read?.text()).toBe('Læst · 1.202')
  await read?.trigger('click')
  expect(mounted.emitted('update:status')).toEqual([['read']])
  expect(mounted.findAll('[aria-pressed="true"]').map((button) => button.text())).toEqual(['Læst · 1.202'])
})
