import { describe, expect, it } from 'vitest'
import type { Rejection } from '../../src/logic/types'
import { bookForm } from '../../src/texts/bookForm'
import { copy } from '../../src/texts/copy'

const rejection = (kind: Rejection['kind'], reason: Rejection['reason'], more: Partial<Rejection> = {}): Rejection => ({
  kind,
  id: 'x1',
  title: 'Fyret',
  reason,
  ...more,
})
const row = (...parts: Parameters<typeof rejection>) => copy.rejectedRows([rejection(...parts)]).join('|')

describe('the texts about a copy', () => {
  it('counts in correct Danish', () => {
    expect(copy.records(1, 1)).toBe('1 bog og 1 æseløre')
    expect(copy.records(1200, 0)).toBe('1.200 bøger')
    expect(copy.records(0, 2)).toBe('2 æselører')
    expect(copy.records(0, 0)).toBe('Ingen nye bøger eller æselører')
    expect(copy.skipped(1)).toMatch(/^1 .* er her allerede og bliver ikke rørt\.$/)
    expect(copy.unreadable(1)).toMatch(/^Én ting .* Den er /)
    expect([1, 2].map(copy.tooMuchUnreadable)).toEqual(['Det drejer sig om én ting.', 'Det drejer sig om 2 ting.'])
    expect(copy.unreadable(2)).toMatch(/^2 ting .* De er /)
  })

  it('has a true reason for everything a copy can hold that is refused', () => {
    expect(row('book', 'missing-title', { title: '' })).toBe('En bog uden titel: Titlen mangler.')
    expect(row('dogEar', 'missing-book')).toBe('Æseløret “Fyret”: Bogen, det hører til, er ikke med.')
    expect(row('dogEar', 'empty', { title: '' })).toBe('Et æseløre uden tekst: Der står ikke noget i det.')
    expect(row('goal', 'empty', { id: '2024', title: '' })).toBe('Læsemålet for 2024: Der er ikke sat et mål.')
    expect(row('goal', 'invalid-value', { id: 'goals', title: '' })).toBe(
      'Et læsemål: Tallet eller året kan ikke bruges.',
    )
    expect(row('book', 'too-large', { field: 'review' })).toBe(
      `“Fyret”: Der står for meget i feltet ${bookForm.review}.`,
    )
    expect(row('book', 'too-large', { field: 'pages' })).toBe(`“Fyret”: Tallet i feltet ${bookForm.pages} er for højt.`)
    expect(row('book', 'too-large', { field: 'legacy' })).toBe(
      '“Fyret”: Der er for meget, som Læsel ikke kender, gemt sammen med den.',
    )
  })

  it('shows identical rows once, with the number', () => {
    const setAside = ['previousReads', 'color', 'previousReads'] as const
    expect(copy.setAsideRows(setAside.map((field) => ({ id: 'b1', title: 'Fyret', field })))).toEqual([
      '“Fyret”: Tidligere læsninger (2 gange)',
      `“Fyret”: ${bookForm.color}`,
    ])
  })

  it('names records that were not taken', () => {
    const names = [
      { kind: 'book', id: 'b1', title: 'Fyret' },
      { kind: 'goal', id: '', title: '' },
      { kind: 'extra', id: '', title: '' },
    ] as const
    expect(copy.recordRows(names)).toEqual(['“Fyret” (b1)', 'Læsemålene', 'Det i kopien, som Læsel ikke kender'])
    // Also when it was all there was.
    expect(copy.refusedHelp).not.toMatch(/resten|det andet/i)
    // The file is then the only place that has them.
    for (const help of [copy.differingHelp, copy.refusedHelp, copy.alreadyThereHelp])
      expect(help).toContain('Behold filen')
  })
})
