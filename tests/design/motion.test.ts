import { afterEach, describe, expect, it, vi } from 'vitest'

import { MOTIONS, play } from '../../src/design/motion'

const element = () => ({ animate: vi.fn() })
const askForLessMotion = (matches: boolean) => vi.stubGlobal('matchMedia', () => ({ matches }))

afterEach(() => vi.unstubAllGlobals())

describe('play', () => {
  it('moves the element', () => {
    askForLessMotion(false)
    const moved = element()
    play(moved as unknown as Element, 'heart')
    expect(moved.animate).toHaveBeenCalledWith(MOTIONS.heart.frames, MOTIONS.heart.timing)
  })

  it('stands still when she has asked for less motion', () => {
    askForLessMotion(true)
    const still = element()
    play(still as unknown as Element, 'heart')
    expect(still.animate).not.toHaveBeenCalled()
  })

  it('does nothing without an element', () => {
    expect(() => play(undefined, 'land')).not.toThrow()
  })
})
