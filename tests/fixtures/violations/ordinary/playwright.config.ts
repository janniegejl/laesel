import { defineConfig, devices } from '@playwright/test'

export default defineConfig({ retries: 0, forbidOnly: true, use: devices['Desktop Chrome'] })
