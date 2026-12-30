import { test } from './fixtures'

test('in a context of its own', async ({ browser }) => {
  await browser.newPage()
})
test('from the page', async ({ page }) => {
  await page.context().browser()?.newContext()
  await page.context().newCDPSession(page)
})
