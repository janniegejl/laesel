// What an import will save, worked out before anything is saved.
import { AppError } from './appError'
import { NotACopyError, readCopy, toLabel, type CopyContent } from './legacyCopy'
import type { Book, DogEar, Goals, LegacyValues, Rejection, SetAside } from './types'

/** What the server has already. Nothing of it is ever overwritten. */
export interface Shelf {
  /** Also those of records that cannot be read. */
  bookIds: ReadonlySet<string>
  dogEarIds: ReadonlySet<string>
  /** Null also when they cannot be read. */
  goals: Goals | null
  hasGoals: boolean
  /** What earlier copies held that Læsel does not know. */
  unknownParts: string | null
}

export interface ImportPlan {
  /** Empty when the copy does not say. */
  savedOn: string
  newBooks: Book[]
  newDogEars: DogEar[]
  /** How many books and dog-ears are on the shelf already. They are left as they are. */
  skipped: number
  importsGoals: boolean
  goals: Goals | null
  /** What the copy holds that Læsel does not know, as JSON text. */
  unknownParts: string | null
  /** In the copy, but not taken, because the user has her own that are different. */
  leftOut: ('goals' | 'unknownParts')[]
  /** Records and goals that cannot come along. */
  rejected: Rejection[]
  /** Fields in the new records that are kept but do not show. */
  setAside: SetAside[]
}

const sameGoals = (a: Goals | null, b: Goals | null) =>
  JSON.stringify([a?.currentGoal, a?.goalsByYear]) === JSON.stringify([b?.currentGoal, b?.goalsByYear])

/** The old app writes an empty list of years when there are no goals. */
const goalsIn = ({ goals }: CopyContent['library']) =>
  goals?.currentGoal !== undefined || Object.keys(goals?.goalsByYear ?? {}).length > 0 ? goals : null

function read(text: string, values: LegacyValues, knownBookIds: ReadonlySet<string>): CopyContent {
  try {
    return readCopy(text, values, { knownBookIds })
  } catch (error) {
    throw error instanceof NotACopyError ? new AppError('not-a-copy', error) : error
  }
}

/** Throws an AppError when the file is not a copy, or when something in it would be lost without a trace. */
export function createPlan(text: string, values: LegacyValues, shelf: Shelf): ImportPlan {
  const { library, savedOn, rejected, setAside } = read(text, values, shelf.bookIds)
  if (rejected.some(({ kind }) => kind === 'extra')) throw new AppError('copy-too-large')

  const newBooks = library.books.filter(({ id }) => !shelf.bookIds.has(id))
  const newDogEars = library.dogEars.filter(({ id }) => !shelf.dogEarIds.has(id))
  const newIds = new Set([...newBooks, ...newDogEars].map(({ id }) => id))
  const found = library.books.length + library.dogEars.length

  const goals = goalsIn(library)
  const { extra } = library
  const leftOut: ImportPlan['leftOut'] = []
  if (goals && shelf.hasGoals && !sameGoals(goals, shelf.goals)) leftOut.push('goals')
  if (extra !== null && shelf.unknownParts !== null && extra !== shelf.unknownParts) leftOut.push('unknownParts')

  const importsGoals = goals !== null && !shelf.hasGoals
  return {
    savedOn,
    newBooks,
    newDogEars,
    skipped: found - newBooks.length - newDogEars.length,
    importsGoals,
    goals: importsGoals ? goals : null,
    unknownParts: shelf.unknownParts === null ? extra : null,
    leftOut,
    rejected,
    setAside: setAside.filter(({ id }) => newIds.has(id)),
  }
}

// ---- Saving ----

/** What the user can recognise a record by. */
export type RecordName = Pick<Rejection, 'kind' | 'id' | 'title'>

/** One document to save. */
export interface ImportRecord extends RecordName {
  /** Below the user: the collection and the name of the document. */
  path: string
  data: object
}

/** In the order they must be saved: a dog-ear never before its book. */
export function toRecords({ newBooks, newDogEars, goals, unknownParts }: ImportPlan) {
  const books = newBooks.map((data): ImportRecord => {
    const { id, title } = data
    return { kind: 'book', id, title: toLabel(title), path: `books/${id}`, data }
  })
  const dogEars = newDogEars.map((data): ImportRecord & { bookId: string } => {
    const { id, bookId, text, characterName } = data
    return { kind: 'dogEar', id, title: toLabel(text) || toLabel(characterName), path: `dogEars/${id}`, data, bookId }
  })
  const settings: ImportRecord[] = []
  if (goals) settings.push({ kind: 'goal', id: '', title: '', path: 'settings/goals', data: goals })
  if (unknownParts !== null)
    settings.push({ kind: 'extra', id: '', title: '', path: 'settings/legacy', data: { legacy: unknownParts } })
  return { books, dogEars, settings }
}

/** Some records were refused by the database. All the others are saved. */
export class RefusedRecordsError extends AppError {
  constructor(readonly records: readonly RecordName[]) {
    super('records-refused')
  }
}

const encoder = new TextEncoder()
const bytesOf = (item: unknown) => encoder.encode(JSON.stringify(item)).length

/** One item over the limit on its own still gets a batch, so nothing is left out. */
export function splitIntoBatches<Item>(items: readonly Item[], limits: { count: number; bytes: number }): Item[][] {
  const batches: Item[][] = []
  let bytes = 0
  for (const item of items) {
    const size = bytesOf(item)
    const last = batches.at(-1)
    if (last && last.length < limits.count && bytes + size <= limits.bytes) {
      last.push(item)
      bytes += size
    } else {
      batches.push([item])
      bytes = size
    }
  }
  return batches
}
