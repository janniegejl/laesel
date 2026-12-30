import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { BOOK_PALETTE } from '../../src/design/bookColors'

const css = readFileSync(fileURLToPath(new URL('../../src/design/tokens.css', import.meta.url)), 'utf8')
const lines = css.split('\n').map((line) => line.trim())
const tokens = new Map(
  lines
    .filter((line) => line.startsWith('--'))
    .map((line) => line.slice(2, -1).split(': '))
    .map(([name = '', value = '']) => [name, value]),
)

/** The colour that a value stands for in one of the themes, also when it only points at another token. */
function resolve(value: string, theme: 'light' | 'dark'): string {
  if (value.startsWith('var(--')) return colorOf(value.slice('var(--'.length, -1), theme)
  if (!value.startsWith('light-dark(')) return value
  const [light = '', dark = ''] = value.slice('light-dark('.length, -1).split(', ')
  return resolve(theme === 'light' ? light : dark, theme)
}
function colorOf(name: string, theme: 'light' | 'dark'): string {
  return resolve(tokens.get(name) ?? '', theme)
}
function brightness(color: string): number {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((at) => {
    const part = Number.parseInt(color.slice(at, at + 2), 16) / 255
    return part <= 0.040_45 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}
function contrast(a: string, b: string): number {
  const [dark = 0, light = 0] = [brightness(a), brightness(b)].toSorted((one, other) => one - other)
  return (light + 0.05) / (dark + 0.05)
}

// Any colour may be changed, as long as the text on it can still be read.
describe.each(['light', 'dark'] as const)('in the %s theme', (theme) => {
  it.each([
    ['ink', 'bg'],
    ['ink', 'card'],
    ['muted', 'bg'],
    ['muted', 'card'],
    ['error', 'bg'],
    ['on-button', 'button'],
    ['on-accent', 'accent'],
    ['on-plum', 'plum'],
    ['on-ribbon', 'ribbon-orange'],
  ])('%s can be read on %s', (text, background) => {
    expect(contrast(colorOf(text, theme), colorOf(background, theme))).toBeGreaterThanOrEqual(4.5)
  })
})

it('carries no link to the source artifact', () => {
  expect(css).not.toContain('claude.ai')
})

it('has the same colours for the books as the code', () => {
  for (const { name, background, motif, text } of BOOK_PALETTE) {
    expect(['', '-motif', '-text'].map((part) => tokens.get(`book-${name}${part}`))).toEqual([background, motif, text])
  }
})

// A book without a colour of its own gets one by its place in the list. A new colour goes at the end.
it('never moves the colours of the books that are there already', () => {
  const names = ['plum', 'coral', 'rose', 'mustard', 'teal', 'blue', 'cream', 'lilac', 'red']
  expect(BOOK_PALETTE.slice(0, names.length).map(({ name }) => name)).toEqual(names)
})
