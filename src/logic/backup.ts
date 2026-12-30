// The copy a user takes out. It is the only backup there is, so nothing may be missing without a word.
import { AppError } from './appError'
import { readCopy, writeCopy } from './legacyCopy'
import { parseLegacy } from './legacyFields'
import { LIMITS } from './limits'
import { readStoredGoals, toCopiedBook, toCopiedDogEar } from './storedDocuments'
import type { Book, DogEar, LegacyValues, Rejection, UserLibrary } from './types'

/** A document as the database has it, not yet looked at. */
export interface StoredDocument {
  collection: string
  id: string
  data: unknown
}

/**
 * The outer field of the copy that holds the documents the app cannot show, or not all of, as they are. Reading a copy
 * takes it for something unknown, so it is kept and comes along in the next copy too.
 */
const UNREADABLE = 'laeselUnreadable'

/** They take up more than a copy can bring back, so a copy with them could not be used. */
export class TooMuchUnreadableError extends AppError {
  constructor(readonly count: number) {
    super('too-much-unreadable')
  }
}

type Found = Pick<UserLibrary, 'goals'> & {
  books: Book[]
  dogEars: DogEar[]
  unknownParts: string | null
  /** Shown, but with something in them that has no room of its own in a copy. */
  incomplete: StoredDocument[]
}

/** Puts a document where it belongs in the library. False when the app cannot read it, or does not know it. */
function take(document: StoredDocument, found: Found): boolean {
  const { collection, id, data } = document
  const place = collection === 'settings' ? `settings/${id}` : collection
  if (place === 'books') {
    const book = toCopiedBook(data)
    return book?.id === id && found.books.push(book) > 0
  }
  if (place === 'dogEars') {
    const dogEar = toCopiedDogEar(data)
    return dogEar?.id === id && found.dogEars.push(dogEar) > 0
  }
  if (place === 'settings/goals') {
    const goals = readStoredGoals(data)
    const isWhole = goals !== null && Object.keys(goals.newer).length === 0
    if (!goals || (!isWhole && Object.keys(goals.item).length === 0)) return false
    found.goals = goals.item
    if (!isWhole) found.incomplete.push(document)
    return true
  }
  if (place === 'settings/legacy') {
    const { legacy } = data as { legacy?: unknown }
    found.unknownParts = typeof legacy === 'string' ? legacy : null
    return found.unknownParts !== null
  }
  return false
}

function joinUnreadable(unknownParts: string | null, unreadable: StoredDocument[]): string | null {
  if (unreadable.length === 0) return unknownParts
  const fields = parseLegacy(unknownParts)
  const earlier = fields[UNREADABLE] === undefined ? [] : [fields[UNREADABLE]].flat()
  const all = new Map([...earlier, ...unreadable].map((document) => [JSON.stringify(document), document]))
  const joined = JSON.stringify({ ...fields, [UNREADABLE]: [...all.values()] })
  if (joined.length > LIMITS.legacy) throw new TooMuchUnreadableError(unreadable.length)
  return joined
}

/** These can be in a user's library, stand in the copy, and are told about if it is read again. */
const HARMLESS: readonly Rejection['reason'][] = ['missing-book', 'empty']

/** Reads the finished copy as an import would. */
function canBeReadAgain(html: string, { books, dogEars }: UserLibrary, values: LegacyValues): boolean {
  const { library, rejected } = readCopy(html, values)
  const dogEarsBack = library.dogEars.length + rejected.filter(({ kind }) => kind === 'dogEar').length
  return (
    library.books.length === books.length &&
    dogEarsBack === dogEars.length &&
    rejected.every(({ reason }) => HARMLESS.includes(reason))
  )
}

export interface Backup {
  html: string
  /** How many documents the app cannot show. They are in the file, but not on the page it shows. */
  unreadable: number
}

export function toBackup(documents: readonly StoredDocument[], today: string, values: LegacyValues): Backup {
  const found: Found = { books: [], dogEars: [], goals: null, unknownParts: null, incomplete: [] }
  const unreadable = documents.filter((document) => !take(document, found))
  const { unknownParts, incomplete, ...known } = found
  const library = { ...known, extra: joinUnreadable(unknownParts, [...unreadable, ...incomplete]) }
  const { html } = writeCopy(library, today, values)
  if (!canBeReadAgain(html, library, values)) throw new AppError('copy-failed')
  return { html, unreadable: unreadable.length }
}
