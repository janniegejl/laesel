// What a user sees and does. Everything is found as she finds it: by what it is, and by its name in src/texts.
// When a page is built in another way, mend this file and not the tests.
import { DOMWrapper, flushPromises, type VueWrapper } from '@vue/test-utils'
import { nextTick } from 'vue'
import { bookshelf } from '../../src/texts/bookshelf'
import { afterReading } from './clock'

export type Page = Pick<VueWrapper, 'findAll'>

const KINDS = {
  button: 'button',
  link: 'a[href]',
  heading: 'h1, h2, h3, h4',
  field: 'input:not([type=radio], [type=checkbox]), select, textarea',
  choice: 'input[type=radio], input[type=checkbox]',
  progress: '[role=progressbar]',
}
type Kind = keyof typeof KINDS

export async function settle() {
  await flushPromises()
  await nextTick()
  await flushPromises()
}

/** What a screen reader says, without what is hidden from it. */
function textOf(element: Element | null | undefined): string {
  const copy = element?.cloneNode(true) as Element | undefined
  for (const hidden of copy?.querySelectorAll('[aria-hidden=true]') ?? []) hidden.remove()
  return copy?.textContent.replaceAll(/\s+/g, ' ').trim() ?? ''
}
/** Two forms in the same test can have the same ids. */
function nearest(element: Element, selector: string): Element | null {
  let around = element.parentElement
  while (around && !around.querySelector(selector)) around = around.parentElement
  return around?.querySelector(selector) ?? null
}
function nameOf(element: Element): string {
  const ids = element.getAttribute('aria-labelledby')?.split(' ') ?? []
  if (ids.length > 0) return ids.map((id) => textOf(nearest(element, `[id="${id}"]`))).join(' ')
  const label = element.id ? nearest(element, `label[for="${element.id}"]`) : null
  return element.getAttribute('aria-label') ?? textOf(label ?? element.closest('label') ?? element)
}

const isHidden = ({ element }: DOMWrapper<Element>) => element.closest('[hidden], [style*="display: none"]') !== null
/** Behind an open dialog nothing can be reached, so there the dialog is all there is. */
const front = (page: Page): Page => page.findAll('dialog[open]').at(-1) ?? page

const allOf = (page: Page, kind: Kind) =>
  front(page)
    .findAll<HTMLInputElement>(KINDS[kind])
    .filter((one) => !isHidden(one))
/** The names of all there are of a kind, in the order of the page. */
export const namesOf = (page: Page, kind: Kind) => allOf(page, kind).map(({ element }) => nameOf(element))
export const has = (page: Page, kind: Kind, name: string) => namesOf(page, kind).includes(name)
export function get(page: Page, kind: Kind, name: string) {
  const found = allOf(page, kind).find(({ element }) => nameOf(element) === name)
  if (!found) throw new Error(`There is no ${kind} "${name}"`)
  return found
}

export async function press(page: Page, name: string, kind: 'button' | 'link' = 'button') {
  afterReading()
  await get(page, kind, name).trigger('click')
  await settle()
}
export async function fill(page: Page, name: string, value: string) {
  await get(page, 'field', name).setValue(value)
  await settle()
}
export async function tick(page: Page, name: string) {
  await get(page, 'choice', name).setValue(true)
  await settle()
}
export const valueOf = (page: Page, name: string) => get(page, 'field', name).element.value
export async function submit(page: Page) {
  await front(page).findAll('form')[0]?.trigger('submit')
  await settle()
}

/** What is wrong, as it is told at the field or on the page. */
export const errorsOn = (page: Page) =>
  page
    .findAll('[role=alert]')
    .map(({ element }) => textOf(element))
    .filter(Boolean)
/** The name of what has the keyboard. */
export const keyboard = () => (document.activeElement ? nameOf(document.activeElement) : '')
/** Whether the browser asks before the page is closed. */
export function asksBeforeClosing() {
  const closing = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(closing)
  return closing.defaultPrevented
}

/** The books on the shelf by their titles. The spines at the top are the same books once more. */
const coversOn = (page: Page) => page.findAll<HTMLElement>('main [data-book]')
export const booksOn = (page: Page) => coversOn(page).map((one) => one.attributes('title'))
export function coverOf(page: Page, title: string) {
  const found = coversOn(page).find((one) => one.attributes('title') === title)
  if (!found) throw new Error(`"${title}" is not on the shelf`)
  return found
}
export async function openBook(page: Page, title: string) {
  await coverOf(page, title).trigger('click')
  await settle()
}
export const giveHeart = (page: Page, title: string) => press(page, bookshelf.book.heart(title))

/** The message at the bottom of the page, or of the dialog that is open. */
export const messagesOn = (page: Page) => page.findAll('.app-toast .message').map((one) => one.text())
/** The part of it that a screen reader reads by itself. */
export const readAloudOn = (page: Page) => page.findAll('.app-toast[role=status] .message').map((one) => one.text())
