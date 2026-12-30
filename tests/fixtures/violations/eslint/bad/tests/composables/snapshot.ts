import { expect } from 'vitest'

export const check = (value: string) => expect(value).toMatchSnapshot()
