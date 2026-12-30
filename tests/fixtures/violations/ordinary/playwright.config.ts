import { defineConfig, devices } from '@playwright/test'

export default defineConfig({ testDir: 'tests/browser', retries: 0, forbidOnly: true, use: devices['Desktop Chrome'] })
