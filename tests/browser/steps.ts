// What several browser tests do on their way, by the names and texts that the user sees.
import { randomUUID } from 'node:crypto'
import AxeBuilder from '@axe-core/playwright'
import { account } from '../../src/texts/account'
import { auth } from '../../src/texts/auth'
import { bookForm } from '../../src/texts/bookForm'
import { bookshelf } from '../../src/texts/bookshelf'
import { layout } from '../../src/texts/layout'
import { signIn as signInTexts } from '../../src/texts/signIn'
import { expect, type test } from './fixtures'

export type Page = Parameters<Parameters<typeof test>[2]>[0]['page']

export const PASSWORD = 'only-for-this-test'

/** Fills in the page for signing in or up, whichever is open. */
export async function sendSignIn(page: Page, email: string, mode: 'sign-in' | 'sign-up' = 'sign-in') {
  await page.getByLabel(auth.email).fill(email)
  await page.getByLabel(auth.passcode).fill(PASSWORD)
  await page.getByRole('button', { name: signInTexts.title[mode], exact: true }).click()
}

export async function expectSignedIn(page: Page, email: string) {
  await expect(page.getByText(layout.signedInAs(email))).toBeVisible()
}

/** Every test has its own user, so they can run side by side. */
export async function signUpNew(page: Page): Promise<string> {
  const email = `${randomUUID()}@example.com`
  await page.goto('/sign-in')
  await page.getByRole('button', { name: auth.signUp, exact: true }).click()
  await sendSignIn(page, email, 'sign-up')
  await expectSignedIn(page, email)
  return email
}

export async function openAccount(page: Page) {
  await page.getByRole('link', { name: account.link }).click()
  await expect(page.getByRole('heading', { name: account.title, exact: true })).toBeVisible()
}

export async function openShelf(page: Page) {
  await page.getByRole('link', { name: bookshelf.menu.bookshelf, exact: true }).click()
}

/** The cover of the book, among those she has read. The same book also stands as a spine at the top. */
export const coverOf = (page: Page, title: string) =>
  page.getByRole('region').getByRole('button').filter({ hasText: title })

export const bookDialog = (page: Page, title: string = bookForm.edit) => page.getByRole('dialog', { name: title })

/** Opens the form of a book she is reading, through the view of the book. */
export async function openForm(page: Page, title: string) {
  await coverOf(page, title).click()
  await page.getByRole('button', { name: bookshelf.view.everything }).click()
  // The fields that put it on the shelf wait folded, as the rest does.
  await bookDialog(page).getByText(bookForm.parts.core, { exact: true }).click()
}

/** Saves the open form, with the button at the top. */
export async function saveBook(page: Page, title: string = bookForm.edit) {
  const dialog = bookDialog(page, title)
  await dialog.getByRole('button', { name: bookForm.save, exact: true }).first().click()
  await expect(dialog).toBeHidden()
}

/** The first book of a new user. */
export async function addFirstBook(page: Page, title: string) {
  await page.getByRole('button', { name: bookshelf.empty.add }).click()
  await bookDialog(page, bookForm.add).getByLabel(bookForm.title).fill(title)
  await saveBook(page, bookForm.add)
  await expect(coverOf(page, title)).toBeVisible()
}

/** ConfirmDialog takes no yes in its first half second, as nobody has read the question so soon. So it is said until it is taken. */
export async function confirmWith(page: Page, answer: string) {
  const dialog = page.getByRole('alertdialog')
  await expect(dialog).toBeVisible()
  await expect(async () => {
    if (await dialog.isVisible()) await dialog.getByRole('button', { name: answer }).click({ timeout: 500 })
    await expect(dialog).toBeHidden({ timeout: 100 })
  }).toPass({ timeout: 5000 })
}

/** The page itself knows when something is only here, as it then asks before it is closed. */
export async function waitUntilSaved(page: Page) {
  const mayClose = () => page.evaluate(() => window.dispatchEvent(new Event('beforeunload', { cancelable: true })))
  await expect.poll(mayClose).toBe(true)
}

/** Looks at what is open now, in both themes. */
export async function expectAccessible(page: Page) {
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    const { violations } = await new AxeBuilder({ page }).analyze()
    const serious = violations.filter(({ impact }) => impact === 'serious' || impact === 'critical')
    const found = serious.map(({ id, nodes }) => `${id}: ${nodes.map(({ html }) => html).join('\n')}`)
    expect(found, `${colorScheme} theme, ${page.url()}`).toEqual([])
  }
}
