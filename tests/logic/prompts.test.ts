import { describe, expect, it } from 'vitest'
import { eveningOf, freshEvening, goBack, nextPrompt, readEvening, showPrompt } from '../../src/logic/prompts'

const TOTAL = 3
const first = () => 0

describe('an evening with the questions', () => {
  it('runs until five in the morning', () => {
    expect(eveningOf(new Date(2026, 2, 4, 4, 59))).toBe(eveningOf(new Date(2026, 2, 3, 20, 0)))
    expect(eveningOf(new Date(2026, 2, 4, 5, 0))).not.toBe(eveningOf(new Date(2026, 2, 3, 20, 0)))
  })

  it('draws every question once before one comes again', () => {
    let evening = freshEvening('a')
    const seen: (number | null)[] = []
    for (let turn = 0; turn < TOTAL; turn++) {
      evening = nextPrompt(evening, TOTAL, true, first)
      seen.push(evening.pick)
    }
    expect(new Set(seen)).toEqual(new Set([0, 1, 2]))
    evening = nextPrompt(evening, TOTAL, true, first)
    expect(evening.used).toEqual([evening.pick])
    expect(evening.pick).not.toBe(seen.at(-1))
  })

  it('may repeat when she wants, but never the one that is open', () => {
    const open = showPrompt(freshEvening('a'), 0)
    expect(nextPrompt(open, TOTAL, false, first).pick).toBe(1)
  })

  it('goes back more than one step', () => {
    const evening = showPrompt(showPrompt(showPrompt(freshEvening('a'), 2), 0), 1)
    expect(goBack(evening).pick).toBe(0)
    expect(goBack(goBack(evening)).pick).toBe(2)
    expect(goBack(goBack(goBack(evening))).pick).toBe(2)
  })

  it('is kept until the morning, and nothing broken is read', () => {
    const saved = JSON.stringify(showPrompt(freshEvening('a'), 1))
    expect(readEvening(saved, 'a', TOTAL).pick).toBe(1)
    expect(readEvening(saved, 'b', TOTAL)).toEqual(freshEvening('b'))
    expect(readEvening('{', 'a', TOTAL)).toEqual(freshEvening('a'))
    expect(readEvening('{"day":"a","used":[9],"pick":null,"before":[]}', 'a', TOTAL)).toEqual(freshEvening('a'))
  })
})
