import { expect } from './fixtures'
import { test } from '@playwright/test'

test('without the guard', () => expect(1).toBe(1))
