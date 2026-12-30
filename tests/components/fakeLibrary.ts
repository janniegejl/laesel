// The books without a database: vi.mock('../../src/data/library', () => import('./fakeLibrary'))
// It has the type of the real one, so what is new there is missed here by the type check and not by the tests.
import { computed, ref, shallowRef } from 'vue'
import { vi } from 'vitest'
import type { LibraryProblem, RefusedChange, UseLibrary } from '../../src/data/library'
import type { DogEar, Goals, StoredBook } from '../../src/logic/types'
import { user } from './fakeAuth'

/** What the server has. A test changes it as another device would. */
export const stored = shallowRef<StoredBook[]>([])
export const ears = shallowRef<DogEar[]>([])
export const goalsNow = shallowRef<Goals | null>(null)
export const refusedEars = shallowRef<DogEar[]>([])
/** Deleted here, and can still be brought back. */
export const hidden = shallowRef<string[]>([])
export const loaded = ref(true)
export const problems = shallowRef<LibraryProblem[] | null>(null)
export const isUnsaved = ref(false)
export const refused = shallowRef<readonly RefusedChange[]>([])

export const calls = {
  saveDogEar: vi.fn<UseLibrary['saveDogEar']>((dogEar) => {
    ears.value = [...ears.value.filter(({ id }) => id !== dogEar.id), dogEar]
    return Promise.resolve()
  }),
  deleteDogEar: vi.fn<UseLibrary['deleteDogEar']>((gone) => {
    ears.value = ears.value.filter(({ id }) => id !== gone)
    return Promise.resolve()
  }),
  addBook: vi.fn<UseLibrary['addBook']>((book) => {
    stored.value = [...stored.value, book]
    return Promise.resolve()
  }),
  updateBook: vi.fn<UseLibrary['updateBook']>((id, changes) => {
    stored.value = stored.value.map((book) => (book.id === id ? { ...book, ...changes } : book))
    return Promise.resolve()
  }),
  deleteBook: vi.fn<UseLibrary['deleteBook']>((bookId) => {
    hidden.value = [...hidden.value, bookId]
    return Promise.resolve({ uid: user.value?.uid ?? '', bookId })
  }),
  restoreBook: vi.fn<UseLibrary['restoreBook']>(({ bookId }) => {
    hidden.value = hidden.value.filter((id) => id !== bookId)
    return Promise.resolve()
  }),
  finishDeleting: vi.fn<UseLibrary['finishDeleting']>(() => Promise.resolve()),
  finishWaitingDeletes: vi.fn<UseLibrary['finishWaitingDeletes']>(() => Promise.resolve()),
}

export const useLibrary = (): UseLibrary => ({
  books: computed(() => stored.value.filter(({ id }) => !hidden.value.includes(id))),
  dogEars: computed(() => ears.value),
  refusedDogEars: computed(() => refusedEars.value),
  goals: goalsNow,
  saveGoal: (year, count) => {
    goalsNow.value = { goalsByYear: { ...goalsNow.value?.goalsByYear, [String(year)]: count } }
    return Promise.resolve()
  },
  forgetRefusedDogEar: (id) => {
    refusedEars.value = refusedEars.value.filter((other) => other.id !== id)
  },
  loaded: computed(() => loaded.value),
  error: computed(() => problems.value),
  hasUnsavedChanges: computed(() => isUnsaved.value),
  refusedChanges: computed(() => refused.value.filter(({ uid }) => uid === user.value?.uid)),
  hasRefusedChanges: computed(() => refused.value.length > 0),
  forgetRefused: (seen) => {
    refused.value = refused.value.filter((other) => other !== seen)
  },
  hasStopped: computed(() => false),
  ...calls,
})

export function startWith(books: StoredBook[]) {
  stored.value = books
  ears.value = []
  goalsNow.value = null
  refusedEars.value = []
  hidden.value = []
  loaded.value = true
  problems.value = null
  isUnsaved.value = false
  refused.value = []
}
