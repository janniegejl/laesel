import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import TopMenu from '../../src/components/organisms/TopMenu.vue'
import { account } from '../../src/texts/account'
import { bookshelf as texts } from '../../src/texts/bookshelf'
import { get, has, keyboard, press } from './user'

const page = { template: '<div />' }
const items = [
  { label: texts.menu.bookshelf, to: '/' },
  { label: account.link, to: '/konto' },
]

let menu: VueWrapper | undefined
afterEach(() => menu?.unmount())

function show() {
  const routes = [
    { path: '/', component: page },
    { path: '/konto', component: page },
  ]
  const router = createRouter({ history: createMemoryHistory(), routes })
  menu = mount(TopMenu, { attachTo: document.body, props: { items }, global: { plugins: [router] } })
  return menu
}

describe('the menu', () => {
  it('is closed by Escape, and the keyboard is on its button again', async () => {
    const mounted = show()
    await press(mounted, texts.menu.open)
    const link = get(mounted, 'link', account.link)
    link.element.focus()
    await link.trigger('keydown', { key: 'Escape' })
    expect(has(mounted, 'button', texts.menu.open)).toBe(true)
    expect(keyboard()).toBe(texts.menu.open)
  })

  it('opens when the icon itself is pressed, although the icon is replaced before the click is over', async () => {
    const mounted = show()
    const button = get(mounted, 'button', texts.menu.open)
    const icon = button.get('svg')
    // A browser lets Vue draw the button again between two listeners.
    button.element.addEventListener('click', () => icon.element.remove())
    await icon.trigger('click')
    expect(has(mounted, 'button', texts.menu.close)).toBe(true)
  })

  it('says which page a link leads to, also from the name', async () => {
    const mounted = show()
    await press(mounted, account.link, 'link')
    await press(mounted, texts.menu.home, 'link')
    expect(mounted.emitted('navigate')).toEqual([['/konto'], ['/']])
  })

  it.each(['metaKey', 'ctrlKey', 'shiftKey'])('says nothing when %s opens the link in another place', async (key) => {
    const mounted = show()
    await get(mounted, 'link', account.link).trigger('click', { [key]: true })
    await get(mounted, 'link', texts.menu.home).trigger('click', { [key]: true })
    expect(mounted.emitted('navigate')).toBeUndefined()
  })
})
