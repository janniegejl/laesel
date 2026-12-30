import type { Page } from '@playwright/test'

export const save = (page: Page) => page.getByRole('button', { name: 'Gem' })
