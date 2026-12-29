import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { BOOK_PALETTE } from '../../src/design/bookColors'

const css = readFileSync(fileURLToPath(new URL('../../src/design/tokens.css', import.meta.url)), 'utf8')
const names = [...css.matchAll(/^[ \t]*--([\w-]+):/gm)].map((match) => match[1] ?? '')

const DANISH_PARTS = [
  'mute',
  'fast',
  'dyb',
  'acc',
  'valgt',
  'flade',
  'stjerne',
  'tom',
  'navn',
  'nyt',
  'papir',
  'linje',
  'gul',
  'fejl',
  'lilla',
  'tekst',
  'titel',
  'bog',
  'blomme',
  'koral',
  'rosa',
  'sennep',
  'petrol',
  'blaa',
  'creme',
  'roed',
  'motiv',
  'pille',
  'kort',
  'felt',
  'skygge',
  'maerke',
  'rund',
  'liste',
  'besked',
  'stor',
  'billede',
  'broed',
  'laesetekst',
  'knap',
  'vigtig',
  'citat',
  'tal',
  'bogryg',
  'forfatter',
  'lille',
  'etiket',
  'mikro',
  'afsnit',
  'side',
  'hbar',
  'k0',
  'k1',
  'k2',
  'k3',
  'k4',
]

describe('tokens.css', () => {
  it('has the accent, background and book shadow from the design', () => {
    expect(css).toContain('--accent: #ff7a3d;')
    expect(css).toContain('--bg: light-dark(#fbf8f4, #17121a);')
    expect(css).toContain('--shadow-book: 7px 0 12px -5px rgba(0,0,0,.4);')
  })

  it('uses no Danish names', () => {
    expect(names.length).toBeGreaterThan(0)
    const danish = names.filter((name) => name.split('-').some((part) => DANISH_PARTS.includes(part)))
    expect(danish).toEqual([])
  })

  it('carries no link to the source artifact', () => {
    expect(css).not.toContain('claude.ai')
  })
})

describe('type styles with a phone size', () => {
  it.each([
    ['app-title', 'clamp(32px, 5vw, 48px)/1.05', 'title'],
    ['page-title', 'clamp(28px, 4vw, 38px)/1.05', 'title'],
    ['section-title', 'clamp(26px, 3.4vw, 34px)/1.05', 'title'],
    ['quote-large', 'clamp(21px, 3vw, 27px)/1.32', 'title'],
    ['number-large', 'clamp(34px, 5vw, 48px)/1', 'title'],
  ])('scales %s between the phone and desktop size', (name, size, family) => {
    expect(css).toContain(`--text-${name}: 600 ${size} var(--font-${family});`)
  })

  it('uses no media queries', () => {
    expect(css).not.toContain('@media')
  })
})

describe('BOOK_PALETTE', () => {
  it('has the nine book colours in a fixed order', () => {
    expect(BOOK_PALETTE.map((color) => color.name)).toEqual([
      'plum',
      'coral',
      'rose',
      'mustard',
      'teal',
      'blue',
      'cream',
      'lilac',
      'red',
    ])
  })

  it('has teal as number five', () => {
    expect(BOOK_PALETTE[4]).toEqual({ name: 'teal', background: '#1f5c57', motif: '#f0c987', text: '#fdf3e4' })
  })

  it('matches the book tokens in tokens.css', () => {
    for (const { name, background, motif, text } of BOOK_PALETTE) {
      expect(css).toContain(`--book-${name}: ${background};`)
      expect(css).toContain(`--book-${name}-motif: ${motif};`)
      expect(css).toContain(`--book-${name}-text: ${text};`)
    }
  })
})
