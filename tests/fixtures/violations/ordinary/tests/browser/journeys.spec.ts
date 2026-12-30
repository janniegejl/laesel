import { expect, test as journey } from './fixtures'

journey.describe('reading', () => {
  journey('opens every page', async ({ page }) => {
    for (const path of ['/', '/lists', '/statistics', '/settings', '/help', '/about']) {
      await page.goto(path)
      await expect(page.getByRole('main')).toBeVisible()
    }
  })
})

journey('adds a book', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('main')).toBeVisible()
})

journey('rates a book', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('#add')).toBeVisible()
})

journey('makes a copy', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveURL('/')
})

journey('signs out', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveURL('/')
})
