import { test as journey } from './fixtures'

for (const name of ['a', 'b', 'c', 'd', 'e', 'f']) {
  journey(name, async ({ page }) => {
    await page.goto(name)
  })
}
