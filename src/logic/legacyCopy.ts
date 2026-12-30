// Reads and writes the copy file of the old app. A user moves a whole library with it, so whatever
// cannot be used is kept in `legacy` and told about in `setAside`, or refused and told about in `rejected`.
import { writePage } from './copyPage'
import {
  bookFormat,
  dogEarFormat,
  isFields,
  parseLegacy,
  rename,
  toNumber,
  toOurs,
  tooLargeField,
  toText,
  translateRecord,
  writeBook,
  writeDogEar,
  type Fields,
  type Format,
} from './legacyFields'
import { LIMITS } from './limits'
import { bookSchema, dogEarSchema, goalsSchema } from './schemas'
import type { Book, DogEar, FieldName, Goals, LegacyValues, Rejection, SetAside, UserLibrary } from './types'

type Reason = Rejection['reason']

export class NotACopyError extends Error {
  override name = 'NotACopyError'
}

export interface CopyContent {
  library: UserLibrary
  /** Empty when the copy does not say. */
  savedOn: string
  rejected: Rejection[]
  setAside: SetAside[]
}

type Report = Pick<CopyContent, 'rejected' | 'setAside'>

// ---- Reading ----

const LABEL_LENGTH = 100

/** Enough of a text to recognise a record by, without cutting an emoji or a letter with an accent in half. */
export function toLabel(value: unknown): string {
  const text = toText(value)
  if (typeof text !== 'string') return ''
  if (text.length <= LABEL_LENGTH) return text
  const start = new Intl.Segmenter('da').segment(text.slice(0, 2 * LABEL_LENGTH))
  return text.slice(0, start.containing(LABEL_LENGTH)?.index ?? LABEL_LENGTH)
}

const hasValidId = (id: unknown) => bookSchema.shape.id.safeParse(id).success

type Read<Item> = { item: Item; setAside: FieldName[] } | { reason: Reason; field?: FieldName }

/** Every value has been looked at before this, so only a limit can stop the record. */
function refuse(field: FieldName | undefined): { reason: Reason; field?: FieldName } {
  return { reason: 'too-large', ...(field && { field }) }
}

function readBook(old: Fields, format: Format, values: LegacyValues): Read<Book> {
  const { id, title, status, genre } = values.bookFields
  if (!hasValidId(old[id])) return { reason: 'invalid-id' }
  const titleText = toText(old[title])
  if (typeof titleText !== 'string' || titleText === '') return { reason: 'missing-title' }
  if (!bookSchema.shape.status.safeParse(old[status]).success) return { reason: 'unknown-status' }
  const { fields, setAside } = translateRecord(old, format)
  const { data, error } = bookSchema.safeParse(
    fields.genre === 'other' ? { ...fields, customGenre: old[genre] } : fields,
  )
  return data ? { item: data, setAside } : refuse(tooLargeField(error))
}

function readDogEar(old: Fields, format: Format, values: LegacyValues, bookIds: Set<unknown>): Read<DogEar> {
  const { id, bookId, kind, text, characterName } = values.dogEarFields
  if (!hasValidId(old[id])) return { reason: 'invalid-id' }
  if (toOurs(values.dogEarKinds, old[kind]) === undefined) return { reason: 'unknown-kind' }
  if (!toText(old[text]) && !toText(old[characterName])) return { reason: 'empty' }
  if (!bookIds.has(old[bookId])) return { reason: 'missing-book' }
  const { fields, setAside } = translateRecord(old, format)
  const { data, error } = dogEarSchema.safeParse(fields)
  return data ? { item: data, setAside } : refuse(tooLargeField(error))
}

interface Reading<Item> {
  kind: Rejection['kind']
  records: unknown[]
  read: (old: Fields) => Read<Item>
  /** What the user can recognise the record by. */
  labels: (old: Fields) => { id: string; title: string }
}

/** The old app saves records with the same id on top of each other, so the last one is kept. */
function readRecords<Item extends { id: string }>({ kind, records, read, labels }: Reading<Item>, report: Report) {
  const accepted = new Map<string, { old: Fields; item: Item; setAside: FieldName[] }>()
  for (const record of records) {
    const old = isFields(record) ? record : {}
    const result = read(old)
    if ('reason' in result) {
      report.rejected.push({ kind, ...labels(old), ...result })
      continue
    }
    const { item, setAside } = result
    const earlier = accepted.get(item.id)
    if (earlier && JSON.stringify(earlier.item) !== JSON.stringify(item)) {
      report.rejected.push({ kind, ...labels(earlier.old), reason: 'duplicate-id' })
    }
    accepted.set(item.id, { old, item, setAside })
  }
  const kept = [...accepted.values()]
  report.setAside.push(...kept.flatMap(({ old, setAside }) => setAside.map((field) => ({ ...labels(old), field }))))
  return kept.map(({ item }) => item)
}

/** Why a goal cannot be used, or undefined when it can. */
function goalProblem(goal: unknown): Reason | undefined {
  if (goal === 0) return 'empty'
  return goalsSchema.safeParse({ currentGoal: goal }).success ? undefined : 'invalid-value'
}

/** The goals that can be used. The others are reported. */
function readGoals(copy: Fields, { copyFields }: LegacyValues, rejected: Rejection[]): Goals | null {
  const report = (id: string, reason: Reason) => rejected.push({ kind: 'goal', id, title: '', reason })
  const goals: Fields = {}

  if (Object.hasOwn(copy, copyFields.currentGoal)) {
    const goal = toNumber(copy[copyFields.currentGoal])
    const problem = goalProblem(goal)
    if (problem) report(copyFields.currentGoal, problem)
    else goals.currentGoal = goal
  }

  const years = copy[copyFields.goalsByYear]
  if (isFields(years)) {
    const usable = Object.entries(years).filter(([year, value]) => {
      const isYear = goalsSchema.safeParse({ goalsByYear: Object.fromEntries([[year, LIMITS.goal.min]]) }).success
      const problem = isYear ? goalProblem(toNumber(value)) : 'invalid-value'
      if (problem) report(year, problem)
      return !problem
    })
    goals.goalsByYear = Object.fromEntries(usable.map(([year, value]) => [year, toNumber(value)]))
  } else if (years !== undefined) {
    report(copyFields.goalsByYear, years === null ? 'empty' : 'invalid-value')
  }
  return Object.keys(goals).length > 0 ? goalsSchema.parse(goals) : null
}

/** The outer fields we do not know, as JSON text. */
function readExtra(copy: Fields, { mark, copyFields }: LegacyValues, rejected: Rejection[]): string | null {
  const known = new Set([mark, ...Object.values(copyFields)])
  const unknown = Object.entries(copy).filter(([name]) => !known.has(name))
  if (unknown.length === 0) return null
  const extra = JSON.stringify(Object.fromEntries(unknown))
  if (extra.length <= LIMITS.legacy) return extra
  rejected.push({ kind: 'extra', id: '', title: '', reason: 'too-large' })
  return null
}

/**
 * The html copy is only searched as text and never opened as a page. Neither its tags nor its data
 * contain "<", so every search stops at the next one. That keeps it fast in any file.
 */
function findData(text: string, mark: string): string {
  if (text.startsWith('{')) return text
  const hasMark = new RegExp(`\\sid\\s*=\\s*["']?${mark}["'\\s>]`, 'i')
  for (const { 0: tag, index } of text.matchAll(/<script[^<>]*>/gi)) {
    if (!hasMark.test(tag)) continue
    const start = index + tag.length
    const end = text.indexOf('<', start)
    if (/^<\/script/i.test(text.slice(end, end + 8))) return text.slice(start, end)
  }
  throw new NotACopyError('The file has no copy in it')
}

function parseCopy(text: string, values: LegacyValues) {
  const data = findData(text.trim(), values.mark)
  let copy: unknown
  try {
    copy = JSON.parse(data)
  } catch {
    // What JSON.parse threw quotes from the file, so it does not come along.
    throw new NotACopyError('The data in the file cannot be read')
  }
  const { books, dogEars } = values.copyFields
  if (!isFields(copy) || copy[values.mark] !== 1) throw new NotACopyError('The file is not a copy')
  const [oldBooks, oldDogEars] = [copy[books], copy[dogEars]]
  if (!Array.isArray(oldBooks) || !Array.isArray(oldDogEars)) throw new NotACopyError('The copy is not complete')
  return { copy, oldBooks: oldBooks as unknown[], oldDogEars: oldDogEars as unknown[] }
}

export interface ReadOptions {
  /** The books already on the shelf. Dog-ears for them are accepted although the file lacks the book. */
  knownBookIds?: ReadonlySet<string>
}

/** Reads a copy, both the html file and its JSON. Throws NotACopyError when the file is something else. */
export function readCopy(text: string, values: LegacyValues, { knownBookIds }: ReadOptions = {}): CopyContent {
  const { copy, oldBooks, oldDogEars } = parseCopy(text, values)
  const report: Report = { rejected: [], setAside: [] }
  const { bookFields, dogEarFields } = values
  const formatOfBooks = bookFormat(values)
  const formatOfDogEars = dogEarFormat(values)

  const books = readRecords(
    {
      kind: 'book',
      records: oldBooks,
      read: (old) => readBook(old, formatOfBooks, values),
      labels: (old) => ({ id: toLabel(old[bookFields.id]), title: toLabel(old[bookFields.title]) }),
    },
    report,
  )
  const bookIds = new Set<unknown>([...books.map(({ id }) => id), ...(knownBookIds ?? [])])
  const dogEars = readRecords(
    {
      kind: 'dogEar',
      records: oldDogEars,
      read: (old) => readDogEar(old, formatOfDogEars, values, bookIds),
      labels: (old) => ({
        id: toLabel(old[dogEarFields.id]),
        title: toLabel(old[dogEarFields.text]) || toLabel(old[dogEarFields.characterName]),
      }),
    },
    report,
  )

  const goals = readGoals(copy, values, report.rejected)
  const extra = readExtra(copy, values, report.rejected)
  const savedOn = copy[values.copyFields.savedOn]
  return {
    library: { books, dogEars, goals, extra },
    savedOn: typeof savedOn === 'string' && /^\d{4}-\d\d-\d\d$/.test(savedOn) ? savedOn : '',
    ...report,
  }
}

// ---- Writing ----

/** Writes a copy in the old format: the data alone, and a page to read with the same data inside. */
export function writeCopy(library: UserLibrary, today: string, values: LegacyValues): { json: string; html: string } {
  const ours = {
    savedOn: today,
    books: library.books.map((book) => writeBook(book, values)),
    dogEars: library.dogEars.map((dogEar) => writeDogEar(dogEar, values)),
    currentGoal: library.goals?.currentGoal,
    goalsByYear: library.goals?.goalsByYear,
  }
  const known = { [values.mark]: 1, ...rename(ours, values.copyFields) }
  const json = JSON.stringify({ ...known, ...parseLegacy(library.extra), ...known })
  // Inside JSON "<" only stands in texts, where \u003c means the same. So no text can end the element.
  const data = json.replaceAll('<', String.raw`\u003c`)
  const element = `<script type="application/json" id="${values.mark}">${data}</script>`
  return { json, html: writePage(library, today, { words: values.page, data: element }) }
}
