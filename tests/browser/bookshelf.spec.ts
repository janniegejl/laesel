import { auth } from '../../src/texts/auth'
import { bookForm } from '../../src/texts/bookForm'
import { bookshelf } from '../../src/texts/bookshelf'
import { common } from '../../src/texts/common'
import { welcome } from '../../src/texts/welcome'
import { expect, test } from './fixtures'
import {
  addFirstBook,
  bookDialog,
  confirmWith,
  coverOf,
  openForm,
  expectAccessible,
  expectSignedIn,
  saveBook,
  sendSignIn,
  signUpNew,
  waitUntilSaved,
} from './steps'

const IN_MAY = 'Havet i maj'
const IN_JUNE = 'Havet i juni'
const REVIEW = 'Bedre end i maj.'

test('a new user signs out and in, adds a book, and still has it when the page is loaded again', async ({ page }) => {
  const email = await signUpNew(page)
  await page.getByRole('button', { name: auth.signOut }).click()
  // Signing out leads to the front page, and from there to the sign-in page.
  // The page is loaded again, so wait for it before it is examined.
  await expect(page.getByRole('button', { name: welcome.enter })).toBeVisible()
  await expectAccessible(page)
  await page.getByRole('button', { name: welcome.enter }).click()
  await expect(page.getByRole('button', { name: auth.forgotPassword })).toBeVisible()
  await expectAccessible(page)
  await sendSignIn(page, email)
  await expectSignedIn(page, email)

  await addFirstBook(page, IN_MAY)
  await expect(page.getByText(bookForm.messages.added(IN_MAY))).toBeVisible()
  await waitUntilSaved(page)

  await page.reload()
  await expect(coverOf(page, IN_MAY)).toBeVisible()
  await expectAccessible(page)
})

test('a book can be edited, deleted and brought back', async ({ page }) => {
  await signUpNew(page)
  await addFirstBook(page, IN_MAY)

  await openForm(page, IN_MAY)
  await bookDialog(page).getByLabel(bookForm.title).fill(IN_JUNE)
  await bookDialog(page).getByText(bookForm.parts.review).click()
  await bookDialog(page).getByLabel(bookForm.review).fill(REVIEW)
  await expectAccessible(page)
  await saveBook(page)
  await expect(page.getByText(bookForm.messages.updated)).toBeVisible()
  // The form came from the view of the book, which is still there.
  await page.getByRole('button', { name: common.back }).click()
  await expect(coverOf(page, IN_MAY)).toBeHidden()

  await openForm(page, IN_JUNE)
  await bookDialog(page).getByRole('button', { name: bookForm.delete.button }).click()
  await confirmWith(page, bookForm.delete.confirm)
  await expect(page.getByText(bookForm.messages.deleted(IN_JUNE, 0))).toBeVisible()
  await expect(coverOf(page, IN_JUNE)).toBeHidden()

  await page.getByRole('button', { name: bookshelf.undo }).click()
  await expect(coverOf(page, IN_JUNE)).toBeVisible()
  await waitUntilSaved(page)
  // What is stored, and not only what the page remembers.
  await page.reload()
  await openForm(page, IN_JUNE)
  await expect(bookDialog(page).getByLabel(bookForm.review)).toHaveValue(REVIEW)
})
