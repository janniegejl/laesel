import { defineConfig, test } from '@playwright/test'

export { test }
export default defineConfig({ use: { contextOptions: { bypassCSP: true } }, projects: [{ testDir: 'tests' }] })
