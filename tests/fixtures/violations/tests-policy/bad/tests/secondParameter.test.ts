import { it } from 'vitest'

it.for([1])('works', (value, context) => {
  context.skip(value === 1)
})
