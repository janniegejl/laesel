import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import TopMenu from '../../src/components/organisms/TopMenu.vue'
import { bookshelf as texts } from '../../src/texts/bookshelf'

const page = { template: '<div />' }
const items = [
  { label: texts.menu.bookshelf, to: '/' },
  { label: 'Konto', to: '/konto' },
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

describe('TopMenu', () => {
  it('is closed by Escape, and the keyboard is on its button again', async () => {
    const mounted = show()
    const button = mounted.get<HTMLElement>('[aria-expanded]')
    await button.trigger('click')
    expect(button.attributes('aria-expanded')).toBe('true')
    const link = mounted.get<HTMLElement>('nav a')
    link.element.focus()
    await link.trigger('keydown', { key: 'Escape' })
    expect(button.attributes('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(button.element)
  })

  it('opens when the icon itself is pressed, although the icon is replaced before the click is over', async () => {
    const mounted = show()
    const button = mounted.get<HTMLElement>('[aria-expanded]')
    const icon = button.get('svg')
    // A browser lets Vue draw the button again between two listeners.
    button.element.addEventListener('click', () => icon.element.remove())
    await icon.trigger('click')
    expect(button.attributes('aria-expanded')).toBe('true')
  })

  it('says which page a link leads to, also from the name', async () => {
    const mounted = show()
    await mounted.findAll('nav a').at(1)?.trigger('click')
    await mounted.get('h1 a').trigger('click')
    expect(mounted.emitted('navigate')).toEqual([['/konto'], ['/']])
  })

  it.each(['metaKey', 'ctrlKey', 'shiftKey'])('says nothing when %s opens the link in another place', async (key) => {
    const mounted = show()
    for (const link of mounted.findAll('a')) await link.trigger('click', { [key]: true })
    expect(mounted.emitted('navigate')).toBeUndefined()
  })
})
