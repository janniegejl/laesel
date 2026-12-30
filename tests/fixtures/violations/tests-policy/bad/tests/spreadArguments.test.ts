import { it } from 'vitest'
const flaky = ['works', { retry: 3 }, () => {}] as const
it(...flaky)
