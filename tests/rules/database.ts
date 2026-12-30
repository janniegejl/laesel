// The database of the checks with the project's own rules, and invented data to put in it.
import { readFileSync } from 'node:fs'
import { initializeTestEnvironment } from '@firebase/rules-unit-testing'
import { setLogLevel } from 'firebase/firestore'
import { expect } from 'vitest'
import type { Book, DogEar, Goals } from '../../src/logic/types'

export const rules = readFileSync('firestore.rules', 'utf8')

/** A file that empties the database needs a `project` of its own, as others may run at the same time. */
export function openDatabase(project = 'demo-laesel') {
  // The library reports each refusal in the terminal, and here they are what we ask for.
  setLogLevel('silent')
  return initializeTestEnvironment({ projectId: project, firestore: { rules } })
}

const outcome = (operation: Promise<unknown>) =>
  operation.then(
    () => 'allowed',
    (error: unknown) => (error instanceof Error && 'code' in error ? error.code : error),
  )
export async function expectAllowed(operation: Promise<unknown>) {
  expect(await outcome(operation)).toBe('allowed')
}
export async function expectDenied(operation: Promise<unknown>) {
  expect(await outcome(operation)).toBe('permission-denied')
}

export const book: Book = { id: 'book-1', title: 'Fyret ved Vestre Rev', status: 'reading' }
export const dogEar: DogEar = { id: 'dog-ear-1', bookId: 'book-1', kind: 'quote' }
export const goals: Goals = { currentGoal: 24, goalsByYear: { 2025: 20, 2026: 24 } }
/** What a copy held that Læsel does not know, as JSON text. */
export const unknownParts = { legacy: '{"theme":"dark"}' }

/** Every kind of document a user has. The id is the document's name. */
export const documents = [
  { collection: 'books', id: book.id, data: book, change: { title: 'Fyret' } },
  { collection: 'dogEars', id: dogEar.id, data: dogEar, change: { text: 'Havet svarede ikke.' } },
  { collection: 'settings', id: 'goals', data: goals, change: { currentGoal: 30 } },
  { collection: 'settings', id: 'legacy', data: unknownParts, change: { legacy: '{}' } },
]
