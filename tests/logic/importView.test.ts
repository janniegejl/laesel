import { describe, expect, it } from 'vitest'
import type { ImportPlan } from '../../src/logic/importPlan'
import { hasNews, leavesOut } from '../../src/logic/importView'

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

  it('leaves something out when any of it stays only in the file', () => {
    expect(leavesOut({ ...nothing, skipped: 4, setAside: [{ id: 'a', title: '', field: 'rating' }] })).toBe(false)
    expect(leavesOut({ ...nothing, differing: [name] })).toBe(true)
    expect(leavesOut({ ...nothing, leftOut: ['unknownParts'] })).toBe(true)
    expect(leavesOut({ ...nothing, rejected: [{ ...name, reason: 'missing-title' }] })).toBe(true)
  })
})
