import { defineConfig } from '@playwright/test'

export default defineConfig({ retries: 1 })
export const more = { ['retries']: 2 }
