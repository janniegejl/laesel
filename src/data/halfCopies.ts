import { computed, shallowReactive, type ComputedRef } from 'vue'
import { readStored, store } from './browserStorage'

/**
 * The copies that may be only half in, for each user, by the day they were made. That is all that is kept: the next
 * one to sign in here may see nothing of what was in the file. Two copies from the same day cannot be told apart.
 */
const known = shallowReactive(new Map<string, readonly string[]>())
/** The browser had no room for these, so what it has is not the truth. */
const notStored = new Set<string>()

const keyOf = (uid: string) => `copy-half-in-${uid}`

function parse(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

function read(uid: string): readonly string[] {
  if (notStored.has(uid)) return known.get(uid) ?? []
  const days = parse(readStored(keyOf(uid)) ?? '[]')
  return Array.isArray(days) ? days.filter((day) => typeof day === 'string') : []
}

function write(uid: string, days: readonly string[]) {
  known.set(uid, days)
  if (store(keyOf(uid), days.length > 0 ? JSON.stringify(days) : null)) notStored.delete(uid)
  else notStored.add(uid)
}

export interface HalfCopies {
  /** The days, where an empty one is a copy that does not say. */
  days: ComputedRef<readonly string[]>
  add: (day: string) => void
  /** It is all in, or she does not need the rest. */
  remove: (day: string) => void
  /** For when the account is gone. */
  forget: () => void
}

export function halfCopiesOf(uid: string): HalfCopies {
  known.set(uid, read(uid))
  const without = (day: string) => read(uid).filter((other) => other !== day)
  return {
    days: computed(() => known.get(uid) ?? []),
    add: (day) => {
      write(uid, [...without(day), day])
    },
    remove: (day) => {
      write(uid, without(day))
    },
    forget: () => {
      write(uid, [])
    },
  }
}
