import { describe, expect, it } from 'vitest'
import type { ImportPlan } from '../../src/logic/importPlan'
import { hasNews, leftOutCount } from '../../src/logic/importView'

const nothing: ImportPlan = {
  savedOn: '',
  newBooks: [],
  newDogEars: [],
  skipped: 0,
  differing: [],
  importsGoals: false,
  goals: null,
  unknownParts: null,
  leftOut: [],
  rejected: [],
  setAside: [],
}
const name = { kind: 'book', id: 'a', title: 'Haven' } as const

describe('a plan', () => {
  it('has something to save when any of the four kinds is new', () => {
    expect(hasNews({ ...nothing, skipped: 4, differing: [name], leftOut: ['goals'] })).toBe(false)
    expect(hasNews({ ...nothing, newBooks: [{ id: 'a', title: 'Haven', status: 'read' }] })).toBe(true)
    expect(hasNews({ ...nothing, newDogEars: [{ id: 'e', bookId: 'a', kind: 'quote', text: 'x' }] })).toBe(true)
    expect(hasNews({ ...nothing, importsGoals: true })).toBe(true)
    expect(hasNews({ ...nothing, unknownParts: '{}' })).toBe(true)
  })

  it('counts everything that stays only in the file', () => {
    expect(leftOutCount({ ...nothing, skipped: 4, setAside: [{ id: 'a', title: '', field: 'rating' }] })).toBe(0)
    expect(leftOutCount({ ...nothing, differing: [name] })).toBe(1)
    expect(leftOutCount({ ...nothing, leftOut: ['goals', 'unknownParts'] })).toBe(2)
    expect(leftOutCount({ ...nothing, differing: [name], rejected: [{ ...name, reason: 'missing-title' }] })).toBe(2)
  })
})
