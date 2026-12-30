import { account } from '../../src/texts/account'
import { auth } from '../../src/texts/auth'
import { errors } from '../../src/texts/errors'
import { expect, test } from './fixtures'
import { PASSWORD, addFirstBook, confirmWith, expectAccessible, openAccount, sendSignIn, signUpNew } from './steps'

test('a deleted account can no longer be signed in to', async ({ page, expectConsoleError }) => {
  const email = await signUpNew(page)
  await addFirstBook(page, 'Havet i maj')

  await openAccount(page)
  await page.getByRole('button', { name: account.deletion.start }).click()
  await page.getByLabel(auth.passcode).fill(PASSWORD)
  await expectAccessible(page)
  await page.getByRole('button', { name: account.deletion.withPassword }).click()
  await confirmWith(page, account.deletion.confirm)
  await expect(page.getByText(account.deletion.done)).toBeVisible()

  // The browser itself writes about the answer with status 400.
  expectConsoleError('accounts:signInWithPassword')
  await sendSignIn(page, email)
  await expect(page.getByText(errors['wrong-credentials'])).toBeVisible()
})
