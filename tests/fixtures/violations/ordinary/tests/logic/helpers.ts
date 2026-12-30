import { expect } from 'vitest'

export const LONG = { timeout: 20_000 }
export const withShelf = (test: () => void) => () => {
  test()
}
export function works() {
  expect(LONG.timeout).toBeGreaterThan(0)
}
