// What an import will save, worked out before anything is saved.
import { AppError } from './appError'
import { NotACopyError, readCopy, toLabel, type CopyContent } from './legacyCopy'
import { isFields, parseLegacy, writeBook, writeDogEar } from './legacyFields'
import { toCopiedBook, toCopiedDogEar } from './storedDocuments'
import type { Book, DogEar, Goals, LegacyValues, Rejection, SetAside } from './types'

/** What the server has already. Nothing of it is ever overwritten. */
export interface Shelf {
  /** What stands in the database, by id, also what cannot be read. */
  books: ReadonlyMap<string, unknown>
  dogEars: ReadonlyMap<string, unknown>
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
  /** Those of the skipped that are different in the copy, for example because it is newer. */
  differing: RecordName[]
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

/** Whatever the order of the fields. `theirs` can be anything the database has. */
function isEqual(ours: unknown, theirs: unknown): boolean {
  if (Array.isArray(ours)) {
    return (
      Array.isArray(theirs) &&
      ours.length === theirs.length &&
      ours.every((item, index) => isEqual(item, theirs[index]))
    )
  }
  if (!isFields(ours) || !isFields(theirs)) return ours === theirs
  const names = Object.keys(ours)
  return (
    names.length === Object.keys(theirs).length &&
    names.every((name) => Object.hasOwn(theirs, name) && isEqual(ours[name], theirs[name]))
  )
}

/** The unknown fields are kept as JSON text, where the order can differ too. */
const openLegacy = (document: unknown) =>
  isFields(document) && typeof document.legacy === 'string'
    ? { ...document, legacy: parseLegacy(document.legacy) }
    : document

/** For two documents as they are in the database. */
export const hasSameContent = (ours: unknown, theirs: unknown): boolean => isEqual(openLegacy(ours), openLegacy(theirs))

type InCopy = (stored: unknown) => unknown
const asJson = (fields: object): unknown => JSON.parse(JSON.stringify(fields))
/** Null when the app cannot read it. */
const asBookInCopy =
  (values: LegacyValues): InCopy =>
  (stored) => {
    const data = toCopiedBook(stored)
    return data && asJson(writeBook(data, values))
  }
const asDogEarInCopy =
  (values: LegacyValues): InCopy =>
  (stored) => {
    const data = toCopiedDogEar(stored)
    return data && asJson(writeDogEar(data, values))
  }

/**
 * Compares what the two would look like in a copy. What is stored can also hold an old value that she has
 * replaced since, and that is not in any copy.
 */
function isDifferent(item: Book | DogEar, stored: ReadonlyMap<string, unknown>, inCopy: InCopy): boolean {
  return stored.has(item.id) && !isEqual(inCopy(item), inCopy(stored.get(item.id)))
}

/** What the copy has and she has not. Null when it has nothing to add. */
export function missingGoals(copy: Goals, own: Goals): Goals | null {
  const years = Object.entries(copy.goalsByYear ?? {}).filter(([year]) => own.goalsByYear?.[year] === undefined)
  const missing: Goals = {
    ...(own.currentGoal === undefined && copy.currentGoal !== undefined && { currentGoal: copy.currentGoal }),
    ...(years.length > 0 && { goalsByYear: Object.fromEntries(years) }),
  }
  return Object.keys(missing).length > 0 ? missing : null
}

/** Whether the copy says something else than she does about a goal that both have. */
export const hasOtherGoals = (copy: Goals, own: Goals) =>
  (own.currentGoal !== undefined && copy.currentGoal !== undefined && own.currentGoal !== copy.currentGoal) ||
  Object.entries(copy.goalsByYear ?? {}).some(([year, goal]) => (own.goalsByYear?.[year] ?? goal) !== goal)

/** The old app writes an empty list of years when there are no goals. */
const goalsIn = ({ goals }: CopyContent['library']) =>
  goals?.currentGoal !== undefined || Object.keys(goals?.goalsByYear ?? {}).length > 0 ? goals : null

/** Half an emoji becomes the sign for something unknown here, and not when the server gets it. */
function wellFormed<Value>(value: Value): Value
function wellFormed(value: unknown): unknown {
  if (typeof value === 'string') return value.toWellFormed()
  if (Array.isArray(value)) return value.map((item: unknown) => wellFormed(item))
  if (!isFields(value)) return value
  return Object.fromEntries(Object.entries(value).map(([name, item]) => [name, wellFormed(item)]))
}

/**
 * Reads the file without looking at what the user has. Throws an AppError when it is not a copy, or when
 * something in it would be lost without a trace. Nothing from the file is in the error.
 */
export function readFile(
  text: string,
  values: LegacyValues,
  knownBookIds: ReadonlySet<string> = new Set(),
): CopyContent {
  const content = readOrRefuse(text, values, knownBookIds)
  if (content.rejected.some(({ kind }) => kind === 'extra')) throw new AppError('copy-too-large')
  const { books, dogEars } = content.library
  return { ...content, library: { ...content.library, books: wellFormed(books), dogEars: wellFormed(dogEars) } }
}

function readOrRefuse(text: string, values: LegacyValues, knownBookIds: ReadonlySet<string>): CopyContent {
  try {
    return readCopy(text, values, { knownBookIds })
  } catch (error) {
    throw error instanceof NotACopyError ? new AppError('not-a-copy') : error
  }
}

/** Throws the same as readFile. */
export function createPlan(text: string, values: LegacyValues, shelf: Shelf): ImportPlan {
  const { library, savedOn, rejected, setAside } = readFile(text, values, new Set(shelf.books.keys()))

  const newBooks = library.books.filter(({ id }) => !shelf.books.has(id))
  const newDogEars = library.dogEars.filter(({ id }) => !shelf.dogEars.has(id))
  const newIds = new Set([...newBooks, ...newDogEars].map(({ id }) => id))
  const found = library.books.length + library.dogEars.length
  const differing = [
    ...library.books.filter((book) => isDifferent(book, shelf.books, asBookInCopy(values))).map(nameOfBook),
    ...library.dogEars.filter((dogEar) => isDifferent(dogEar, shelf.dogEars, asDogEarInCopy(values))).map(nameOfDogEar),
  ]

  const goals = goalsIn(library)
  const { extra } = library
  const leftOut: ImportPlan['leftOut'] = []
  // Goals of hers that cannot be read are not added to.
  if (goals && shelf.hasGoals && (!shelf.goals || hasOtherGoals(goals, shelf.goals))) leftOut.push('goals')
  if (extra !== null && shelf.unknownParts !== null && !isEqual(parseLegacy(extra), parseLegacy(shelf.unknownParts)))
    leftOut.push('unknownParts')

  const added = goals && (shelf.hasGoals ? shelf.goals && missingGoals(goals, shelf.goals) : goals)
  const importsGoals = added !== null
  return {
    savedOn,
    newBooks,
    newDogEars,
    skipped: found - newBooks.length - newDogEars.length,
    differing,
    importsGoals,
    goals: added,
    unknownParts: shelf.unknownParts === null ? extra : null,
    leftOut,
    rejected,
    setAside: setAside.filter(({ id }) => newIds.has(id)),
  }
}

// ---- Saving ----

/** What the user can recognise a record by. */
export type RecordName = Pick<Rejection, 'kind' | 'id' | 'title'>

const nameOfBook = ({ id, title }: Book): RecordName => ({ kind: 'book', id, title: toLabel(title) })
const nameOfDogEar = ({ id, text, characterName }: DogEar): RecordName => ({
  kind: 'dogEar',
  id,
  title: toLabel(text) || toLabel(characterName),
})

/** One document to save. */
export interface ImportRecord extends RecordName {
  /** Below the user: the collection and the name of the document. */
  path: string
  data: object
}

/** In the order they must be saved: a dog-ear never before its book. */
export function toRecords({ newBooks, newDogEars, goals, unknownParts }: ImportPlan) {
  const books = newBooks.map((data): ImportRecord => ({ ...nameOfBook(data), path: `books/${data.id}`, data }))
  const dogEars = newDogEars.map((data) => ({
    ...nameOfDogEar(data),
    path: `dogEars/${data.id}`,
    data,
    bookId: data.bookId,
  }))
  const settings: ImportRecord[] = []
  if (goals) settings.push({ kind: 'goal', id: '', title: '', path: 'settings/goals', data: goals })
  if (unknownParts !== null)
    settings.push({ kind: 'extra', id: '', title: '', path: 'settings/legacy', data: { legacy: unknownParts } })
  return { books, dogEars, settings }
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
