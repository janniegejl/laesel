import { auth } from '../../src/texts/auth'
import { bookForm } from '../../src/texts/bookForm'
import { bookshelf } from '../../src/texts/bookshelf'
import { expect, test } from './fixtures'
import {
  bookDialog,
  confirmWith,
  coverOf,
  expectAccessible,
  expectSignedIn,
  saveBook,
  sendSignIn,
  signUpNew,
  waitUntilSaved,
} from './steps'

test('a new user signs out and in, adds a book, and still has it when the page is loaded again', async ({ page }) => {
  const email = await signUpNew(page)
  await page.getByRole('button', { name: auth.signOut }).click()
  await expect(page.getByRole('button', { name: auth.forgotPassword })).toBeVisible()
  await expectAccessible(page)
  await sendSignIn(page, email)
  await expectSignedIn(page, email)

  await page.getByRole('button', { name: bookshelf.empty.add }).click()
  const form = bookDialog(page, bookForm.add)
  await form.getByLabel(bookForm.title).fill('Havet i maj')
  await form.getByLabel(bookForm.author).fill('Ida Lund')
  await saveBook(page, bookForm.add)
  await expect(page.getByText(bookForm.messages.added('Havet i maj'))).toBeVisible()
  await waitUntilSaved(page)

  await page.reload()
  await expect(coverOf(page, 'Havet i maj')).toBeVisible()
  await expectAccessible(page)
})

test('a book can be edited, deleted and brought back', async ({ page }) => {
  await signUpNew(page)
  await page.getByRole('button', { name: bookshelf.empty.add }).click()
  await bookDialog(page, bookForm.add).getByLabel(bookForm.title).fill('Havet i maj')
  await saveBook(page, bookForm.add)

  await coverOf(page, 'Havet i maj').click()
  await bookDialog(page).getByLabel(bookForm.title).fill('Havet i juni')
  await bookDialog(page).getByLabel(bookForm.review).fill('Bedre end i maj.')
  await expectAccessible(page)
  await saveBook(page)
  await expect(page.getByText(bookForm.messages.updated)).toBeVisible()
  await expect(coverOf(page, 'Havet i maj')).toBeHidden()

  await coverOf(page, 'Havet i juni').click()
  await bookDialog(page).getByRole('button', { name: bookForm.delete.button }).click()
  await confirmWith(page, bookForm.delete.confirm)
  await expect(page.getByText(bookForm.messages.deleted('Havet i juni', 0))).toBeVisible()
  await expect(coverOf(page, 'Havet i juni')).toBeHidden()

  await page.getByRole('button', { name: bookshelf.undo }).click()
  await expect(coverOf(page, 'Havet i juni')).toBeVisible()
  await waitUntilSaved(page)
  // What is stored, and not only what the page remembers.
  await page.reload()
  await coverOf(page, 'Havet i juni').click()
  await expect(bookDialog(page).getByLabel(bookForm.review)).toHaveValue('Bedre end i maj.')
})
