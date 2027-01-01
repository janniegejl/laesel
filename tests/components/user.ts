// What a user sees and does. Everything is found as she finds it: by what it is, and by its name in src/texts.
// When a page is built in another way, mend this file and not the tests.
import { DOMWrapper, flushPromises, type VueWrapper } from '@vue/test-utils'
import { vi } from 'vitest'
import { nextTick } from 'vue'
import { bookForm } from '../../src/texts/bookForm'
import { bookshelf } from '../../src/texts/bookshelf'
import { afterReading } from './clock'

export type Page = Pick<VueWrapper, 'findAll'>

const KINDS = {
  button: 'button',
  link: 'a[href]',
  heading: 'h1, h2, h3, h4',
  // A file cannot be typed into.
  field: 'input:not([type=radio], [type=checkbox], [type=file]), select, textarea',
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
/** On the dimmed page around the dialog in front. The test page has no sizes, so every point is outside its box. */
export async function pressBeside(page: Page) {
  const dialog = page.findAll('dialog[open]').at(-1)
  await dialog?.trigger('pointerdown', { clientX: 5, clientY: 5 })
  await dialog?.trigger('click', { clientX: 5, clientY: 5 })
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
/** Saves. A book that becomes read may first be asked about, and then she says to save it as it is. */
export async function submit(page: Page) {
  await front(page).findAll('form')[0]?.trigger('submit')
  await settle()
  if (has(page, 'button', bookForm.askMore.no)) await press(page, bookForm.askMore.no)
}

/** What is wrong, as it is told at the field or on the page. */
export const errorsOn = (page: Page) =>
  page
    .findAll('[role=alert]')
    .map(({ element }) => textOf(element))
    .filter(Boolean)
/** The places that a screen reader reads from by itself. It only does so when they were there before the words. */
export const placesRead = (page: Page) => page.findAll('[role=status], [role=alert]').map(({ element }) => element)
/** Nothing on the page can be used now. */
export const isLocked = (page: Page) => page.findAll('main').some(({ element }) => element.closest('[inert]') !== null)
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
/** The form of a book: straight away for one she is reading, and by way of its view for any other. */
export async function openBook(page: Page, title: string) {
  await coverOf(page, title).trigger('click')
  await settle()
  if (has(page, 'button', bookshelf.view.edit)) await press(page, bookshelf.view.edit)
}
/** The name of a filter is followed by how many books it finds. */
const fullName = (page: Page, name: string) => namesOf(page, 'button').find((one) => one.startsWith(name)) ?? name
export const filterBy = (page: Page, name: string) => press(page, fullName(page, name))
export const isChosen = (page: Page, name: string) =>
  get(page, 'button', fullName(page, name)).attributes('aria-pressed') === 'true'
export const giveHeart = (page: Page, title: string) => press(page, bookshelf.book.heart(title))

/** The message at the bottom of the page, or of the dialog that is open. */
export const messagesOn = (page: Page) => page.findAll('.app-toast .message').map((one) => one.text())
/** The part of it that a screen reader reads by itself. */
export const readAloudOn = (page: Page) => page.findAll('.app-toast[role=status] .message').map((one) => one.text())
/** What she points at to make it stay. */
export const toastOn = (page: Pick<VueWrapper, 'get'>) => page.get('.app-toast .box')
/** Lays out the page as a browser would, with the top of the message this far from the bottom of the window. */
export function putToastAt(fromBottom: number) {
  return vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    return new DOMRect(0, this.matches('.app-toast .box') ? window.innerHeight - fromBottom : 0, 300, 70)
  })
}
/** The empty room at the end of the page, so its last button can be scrolled free of the message. */
export const roomBelow = (page: Pick<VueWrapper, 'get'>) =>
  Number.parseInt(page.get<HTMLElement>('.page-layout').element.style.paddingBottom || '0')
