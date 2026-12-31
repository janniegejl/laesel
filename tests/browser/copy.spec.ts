import { pathToFileURL } from 'node:url'
import { account } from '../../src/texts/account'
import { bookForm } from '../../src/texts/bookForm'
import { bookshelf } from '../../src/texts/bookshelf'
import { common } from '../../src/texts/common'
import { copy } from '../../src/texts/copy'
import { expect, test } from './fixtures'
import { bookDialog, coverOf, openAccount, openShelf, signUpNew, type Page } from './steps'

const TITLE = 'Haven om natten'
const SCRIPT = '<script>alert("hej")</script>'
const REVIEW = `Smuk & stille.\nJeg læste ${SCRIPT} og &amp; og \\u003c på side 3.`

async function chooseCopy(page: Page, file: string) {
  const picker = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: account.copy.load }).click()
  await (await picker).setFiles(file)
}

test('a copy with a script in a review is loaded, shown as text and saved again', async ({ page }, testInfo) => {
  await signUpNew(page)
  await openAccount(page)
  await chooseCopy(page, 'tests/fixtures/copy/sample.html')
  await expect(page.getByRole('heading', { name: account.copy.askTitle })).toBeVisible()
  await page.getByRole('button', { name: account.copy.confirm }).click()
  // The trial copy also has records that nobody can use.
  await expect(page.getByRole('heading', { name: account.copy.partlyTitle })).toBeVisible()
  await expect(page.getByRole('heading', { name: copy.refusedTitle })).toBeHidden()
  await page.getByRole('button', { name: account.copy.close }).click()

  await openShelf(page)
  // A read book is looked at first, and changed from there.
  await coverOf(page, TITLE).click()
  await page.getByRole('button', { name: bookshelf.view.edit }).click()
  await expect(bookDialog(page).getByLabel(bookForm.review)).toHaveValue(REVIEW)
  await bookDialog(page).getByRole('button', { name: bookForm.cancel }).click()
  await page.getByRole('button', { name: common.back }).click()

  await openAccount(page)
  const sent = page.waitForEvent('download')
  await page.getByRole('button', { name: account.copy.save }).click()
  const download = await sent
  await expect(page.getByText(copy.sent(download.suggestedFilename()))).toBeVisible()
  const file = testInfo.outputPath(download.suggestedFilename())
  await download.saveAs(file)

  // Everything in the new file is here already, and nothing in it is different.
  await chooseCopy(page, file)
  await expect(page.getByText(account.copy.allThere)).toBeVisible()
  await expect(page.getByRole('heading', { name: copy.differingTitle })).toBeHidden()

  // She can also open the file itself. It has no security headers, so only the escaping stops the script.
  const opened = await page.context().newPage()
  const dialogs: string[] = []
  opened.on('dialog', (dialog) => {
    dialogs.push(dialog.message())
    return dialog.dismiss()
  })
  await opened.goto(pathToFileURL(file).href)
  await expect(opened.getByRole('article').filter({ hasText: TITLE })).toContainText(SCRIPT)
  expect(dialogs).toEqual([])
})
