import { expect } from './fixtures'

const { test } = await import('playwright/test')
test('without the guard', () => expect(1).toBe(1))
