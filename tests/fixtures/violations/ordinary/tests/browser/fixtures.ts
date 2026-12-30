import { test as base, expect, type BrowserContext } from '@playwright/test'

export { expect }

export const test = base.extend<{ watched: BrowserContext }>({
  watched: [async ({ context }, use) => use(context), { auto: true }],
})
