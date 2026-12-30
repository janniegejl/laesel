import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import SortMenu from '../../src/components/molecules/SortMenu.vue'
import type { SortOrder } from '../../src/logic/shelf'
import { bookshelf as texts } from '../../src/texts/bookshelf'

const { orders } = texts.sort

let page: VueWrapper | undefined
afterEach(() => page?.unmount())

function show(order: SortOrder = 'date') {
  const mounted = mount(SortMenu, {
    // The keyboard only moves between elements that are in the document.
    attachTo: document.body,
    props: { modelValue: order, 'onUpdate:modelValue': (modelValue) => mounted.setProps({ modelValue }) },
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

describe('SortMenu', () => {
  const sortButton = (mounted: VueWrapper) => mounted.get<HTMLElement>('[aria-haspopup="menu"]')

  async function openByKeyboard(mounted: VueWrapper) {
    sortButton(mounted).element.focus()
    await press('Enter')
    expect(sortButton(mounted).attributes('aria-expanded')).toBe('true')
  }

  it('is opened, moved about in and chosen from with the keyboard, which then is on the button again', async () => {
    const mounted = show('title')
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
    expect(mounted.emitted('update:modelValue')).toEqual([['favorite']])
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
    expect(mounted.emitted('update:modelValue')).toBeUndefined()
  })

  it('says which order is chosen', async () => {
    const mounted = show('author')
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
})
