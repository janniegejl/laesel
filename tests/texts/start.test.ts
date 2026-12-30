import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { layout } from '../../src/texts/layout'

it('says that it is opening before the script is here, in the same words as after', () => {
  expect(readFileSync('index.html', 'utf8')).toContain(`<p>${layout.starting}</p>`)
})
