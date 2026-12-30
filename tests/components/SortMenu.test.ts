import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import SortMenu from '../../src/components/molecules/SortMenu.vue'
import type { SortOrder } from '../../src/logic/shelf'
import { bookshelf as texts } from '../../src/texts/bookshelf'
import { has, keyboard, namesOf, press } from './user'

const { orders } = texts.sort

let page: VueWrapper | undefined
afterEach(() => page?.unmount())

function show(order: SortOrder) {
  const mounted = mount(SortMenu, {
    // The keyboard only moves between elements that are in the document.
    attachTo: document.body,
    props: { modelValue: order, 'onUpdate:modelValue': (modelValue) => mounted.setProps({ modelValue }) },
  })
  page = mounted
  return mounted
}

/** What a browser does: a button that has the keyboard is clicked by Enter, unless the page takes the key itself. */
async function type(key: string) {
  const element = document.activeElement
  if (!(element instanceof HTMLElement)) throw new Error('Nothing has the keyboard')
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
  const isLeftToBrowser = element.dispatchEvent(event)
  if (isLeftToBrowser && key === 'Enter' && element instanceof HTMLButtonElement) element.click()
  await nextTick()
}

describe('the menu for the order', () => {
  const button = (order: SortOrder) => `${texts.sort.label} ${orders[order]}`
  const isOpen = (mounted: VueWrapper) => namesOf(mounted, 'button').length > 1

  async function openByKeyboard(mounted: VueWrapper) {
    mounted.get('button').element.focus()
    await type('Enter')
    expect(isOpen(mounted)).toBe(true)
  }

  it('is opened, moved about in and chosen from with the keyboard, which then is on the button again', async () => {
    const mounted = show('title')
    await openByKeyboard(mounted)
    // It begins on the order that is chosen now.
    expect(keyboard()).toBe(orders.title)
    const choices = namesOf(mounted, 'button').slice(1)
    const next = choices[choices.indexOf(orders.title) + 1]
    await type('ArrowDown')
    expect(keyboard()).toBe(next)
    await type('ArrowUp')
    expect(keyboard()).toBe(orders.title)
    await type('ArrowDown')
    await type('Enter')
    expect(mounted.emitted('update:modelValue')).toHaveLength(1)
    expect(isOpen(mounted)).toBe(false)
    expect(keyboard()).toBe(`${texts.sort.label} ${next}`)
  })

  it('is closed by Escape without choosing, and the keyboard is on the button again', async () => {
    const mounted = show('title')
    await openByKeyboard(mounted)
    await type('ArrowDown')
    await type('Escape')
    expect(isOpen(mounted)).toBe(false)
    expect(keyboard()).toBe(button('title'))
    expect(mounted.emitted('update:modelValue')).toBeUndefined()
  })

  it('is closed by a click beside it', async () => {
    const mounted = show('author')
    await press(mounted, button('author'))
    expect(mounted.get('[aria-checked=true]').text()).toBe(orders.author)
    document.body.click()
    await nextTick()
    expect(isOpen(mounted)).toBe(false)
    expect(has(mounted, 'button', button('author'))).toBe(true)
  })
})
