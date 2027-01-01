import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { sidespring as texts } from '../../src/texts/sidespring'
import ConversationPrompts from '../../src/components/organisms/ConversationPrompts.vue'
import { has, press } from './user'

const TOTAL = texts.questions.length
const show = () => mount(ConversationPrompts, { attachTo: document.body })
enableAutoUnmount(afterEach)
beforeEach(() => {
  localStorage.clear()
  // Without motion the page turns at once. A test cannot wait for leaves that are never drawn.
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
})
afterEach(() => vi.unstubAllGlobals())

it('opens a question when the book is pressed, counts it and can start again', async () => {
  const page = show()
  expect(page.text()).toContain(texts.start)
  await press(page, texts.next)
  expect(page.text()).toContain(texts.used(1, TOTAL))
  expect(page.text()).not.toContain(texts.start)
  expect(has(page, 'button', texts.back)).toBe(false)
  await press(page, texts.next)
  expect(has(page, 'button', texts.back)).toBe(true)
  await press(page, texts.restart)
  expect(page.text()).toContain(texts.used(0, TOTAL))
  expect(page.text()).toContain(texts.start)
})

it('fills the whole screen when she asks for it, and leaves it again', async () => {
  const enter = vi.fn(() => Promise.resolve())
  const leave = vi.fn(() => Promise.resolve())
  const page = show()
  Object.assign(page.element, { requestFullscreen: enter })
  await press(page, texts.fullScreen)
  expect(enter).toHaveBeenCalledOnce()

  Object.assign(document, { exitFullscreen: leave })
  Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: page.element })
  await press(page, texts.leaveFullScreen)
  expect(leave).toHaveBeenCalledOnce()
  Reflect.deleteProperty(document, 'fullscreenElement')
})

it('still has the question of the evening when she comes back', async () => {
  await press(show(), texts.next)
  expect(show().text()).toContain(texts.used(1, TOTAL))
})
