import { expect, type Page } from '@playwright/test'

export const check = (page: Page) => expect(page.locator('p')).toHaveText(/Reolen/)
