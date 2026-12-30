import { computed, shallowReactive, type ComputedRef } from 'vue'
import { readStored, store } from './browserStorage'

/** The users whose account may be half deleted, as far as this tab knows. */
const known = shallowReactive(new Map<string, boolean>())
const keyOf = (uid: string) => `deletion-interrupted-${uid}`

export interface InterruptedDeletion {
  /** Not true because of an attempt that is still going on. */
  isInterrupted: ComputedRef<boolean>
  /** Before the attempt, as the tab can be closed in the middle of it. */
  begin: () => void
  end: (how: 'interrupted' | 'nothing-deleted') => void
  /** The account is gone, or she keeps it as it is now. */
  forget: () => void
}

/** Kept in this browser, and only with the id of the user. */
export function interruptedDeletionOf(uid: string): InterruptedDeletion {
  if (!known.has(uid)) known.set(uid, readStored(keyOf(uid)) !== null)
  const set = (isInterrupted: boolean) => {
    known.set(uid, isInterrupted)
    store(keyOf(uid), isInterrupted ? 'yes' : null)
  }
  const isInterrupted = computed(() => known.get(uid) ?? false)
  return {
    isInterrupted,
    begin: () => {
      store(keyOf(uid), 'yes')
    },
    end: (how) => {
      // An earlier attempt can have deleted something, whatever became of this one.
      set(how === 'interrupted' || isInterrupted.value)
    },
    forget: () => {
      set(false)
    },
  }
}
