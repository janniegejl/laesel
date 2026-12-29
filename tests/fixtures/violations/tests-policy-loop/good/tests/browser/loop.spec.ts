import { test as journey } from '@playwright/test'

journey('all pages', async ({ page }) => {
  for (const name of ['a', 'b', 'c', 'd', 'e', 'f']) await page.goto(name)
})
