import { expect, test } from '@playwright/test'

test.describe('journeys', () => {
  test('journey 1', async ({ page }) => {
    await expect(page).toHaveTitle('Læsel')
  })
  test('journey 2', async ({ page }) => {
    await expect(page).toHaveTitle('Læsel')
  })
  test('journey 3', async ({ page }) => {
    await expect(page).toHaveTitle('Læsel')
  })
  test('journey 4', async ({ page }) => {
    await expect(page).toHaveTitle('Læsel')
  })
  test('journey 5', async ({ page }) => {
    await expect(page).toHaveTitle('Læsel')
  })
})

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})
