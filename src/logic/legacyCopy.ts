// Reads and writes the copy file of the old app. A user moves a whole library with it, so whatever
// cannot be translated is kept in `legacy` or reported in `rejected`. Nothing disappears quietly.
import type { z } from 'zod'
import { writePage } from './copyPage'
import { LIMITS } from './limits'
import { bookSchema, dogEarSchema, goalsSchema } from './schemas'
import type { Book, DogEar, Goals, LegacyValues, Rejection, UserLibrary } from './types'

/**
 * A parsed JSON object. New ones are only made with fromEntries or spread, never with fields[name] = value:
 * then a name such as __proto__ in a file is a field like any other.
 */
type Fields = Record<string, unknown>
type Table = Readonly<Record<string, string>>
type Reason = Rejection['reason']

export class NotACopyError extends Error {
  override name = 'NotACopyError'
}

export interface CopyContent {
  library: UserLibrary
  /** Empty when the copy does not say. */
  savedOn: string
  rejected: Rejection[]
}

const isFields = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** From the old name or value to ours. */
const toOurs = (table: Table, old: unknown) => Object.keys(table).find((ours) => table[ours] === old)

// ---- Reading ----

/** Turns an old value into ours, or into undefined when it cannot be translated. */
type Translate = (old: unknown) => unknown

/** What the old app does with +x || 0. Text without a number in it is left as it is, so it is not lost. */
function toNumber(old: unknown): unknown {
  if (typeof old !== 'string' && old !== null) return old
  const number = Number(old)
  return Number.isNaN(number) ? old : number
}

/** An object inside a field. One unknown name in it, and the whole field counts as unknown. */
function renameInside(old: unknown, names: Table): Fields | undefined {
  if (!isFields(old)) return undefined
  const entries = Object.entries(old).map(([oldName, value]) => [toOurs(names, oldName), value] as const)
  return entries.some(([name]) => name === undefined) ? undefined : (Object.fromEntries(entries) as Fields)
}

function toGenre(old: unknown, genres: Table): string | undefined {
  return toOurs(genres, old) ?? (typeof old === 'string' ? 'other' : undefined)
}

function bookTranslations(values: LegacyValues): Map<string, Translate> {
  return new Map<string, Translate>([
    ['rating', toNumber],
    ['pages', toNumber],
    ['currentPage', toNumber],
    ['authorGender', (old) => toOurs(values.authorGenders, old)],
    ['genre', (old) => toGenre(old, values.genres)],
    ['motif', (old) => toOurs(values.motifs, old)],
    ['spineColors', (old) => renameInside(old, values.spineColorFields)],
    [
      'previousReads',
      (old) => (Array.isArray(old) ? old.map((entry) => renameInside(entry, values.previousReadFields)) : undefined),
    ],
  ])
}

function dogEarTranslations(values: LegacyValues): Map<string, Translate> {
  return new Map<string, Translate>([
    ['page', toNumber],
    ['kind', (old) => toOurs(values.dogEarKinds, old)],
  ])
}

const isTooLarge = (error: z.ZodError) => error.issues.some(({ code }) => code === 'too_big')

interface Format {
  names: Table
  translations: Map<string, Translate>
  shape: Readonly<Record<string, z.ZodType>>
}

/** Our fields, with everything unknown or unusable as JSON text in `legacy`, under its old name. */
function translateRecord(old: Fields, { names, translations, shape }: Format): Fields {
  const translated: [string, unknown][] = []
  const unknown: [string, unknown][] = []
  for (const [oldName, value] of Object.entries(old)) {
    const name = toOurs(names, oldName)
    const translate = name === undefined ? undefined : translations.get(name)
    const ours = translate ? translate(value) : value
    const check = name === undefined ? undefined : shape[name]?.safeParse(ours)
    // A value over a limit goes on, so that the whole record is refused.
    const isUsable = check !== undefined && (check.success || isTooLarge(check.error))
    if (name !== undefined && isUsable) translated.push([name, ours])
    else unknown.push([oldName, value])
  }
  if (unknown.length > 0) translated.push(['legacy', JSON.stringify(Object.fromEntries(unknown))])
  return Object.fromEntries(translated)
}

/** Enough of a text to recognise a record by. */
const toLabel = (value: unknown) => (typeof value === 'string' ? value.slice(0, 100) : '')

const hasValidId = (id: unknown) => bookSchema.shape.id.safeParse(id).success

type Read<Item> = { item: Item } | { reason: Reason }

function readBook(old: Fields, format: Format, values: LegacyValues): Read<Book> {
  const { id, title, status, genre } = values.bookFields
  if (!hasValidId(old[id])) return { reason: 'invalid-id' }
  if (typeof old[title] !== 'string' || old[title] === '') return { reason: 'missing-title' }
  if (!bookSchema.shape.status.safeParse(old[status]).success) return { reason: 'unknown-status' }
  const fields = translateRecord(old, format)
  const book = bookSchema.safeParse(fields.genre === 'other' ? { ...fields, customGenre: old[genre] } : fields)
  // Only a limit can stop it here: every field has been looked at.
  return book.success ? { item: book.data } : { reason: 'too-large' }
}

function readDogEar(old: Fields, format: Format, values: LegacyValues, bookIds: Set<unknown>): Read<DogEar> {
  const { id, bookId, kind, text, characterName } = values.dogEarFields
  if (!hasValidId(old[id])) return { reason: 'invalid-id' }
  if (toOurs(values.dogEarKinds, old[kind]) === undefined) return { reason: 'unknown-kind' }
  if (!old[text] && !old[characterName]) return { reason: 'empty' }
  if (!bookIds.has(old[bookId])) return { reason: 'missing-book' }
  const dogEar = dogEarSchema.safeParse(translateRecord(old, format))
  return dogEar.success ? { item: dogEar.data } : { reason: 'too-large' }
}

interface Reading<Item> {
  records: unknown[]
  read: (old: Fields) => Read<Item>
  report: (old: Fields, reason: Reason) => void
}

/** The old app saves records with the same id on top of each other, so the last one is kept. */
function readRecords<Item extends { id: string }>({ records, read, report }: Reading<Item>): Item[] {
  const accepted = new Map<string, { old: Fields; item: Item }>()
  for (const record of records) {
    const old = isFields(record) ? record : {}
    const result = read(old)
    if ('reason' in result) {
      report(old, result.reason)
      continue
    }
    const earlier = accepted.get(result.item.id)
    if (earlier && JSON.stringify(earlier.item) !== JSON.stringify(result.item)) report(earlier.old, 'duplicate-id')
    accepted.set(result.item.id, { old, item: result.item })
  }
  return [...accepted.values()].map(({ item }) => item)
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

/** The html copy is only searched as text and never opened as a page. Its data never contains "<". */
function findData(text: string, mark: string): string {
  if (text.startsWith('{')) return text
  const element = new RegExp(`<script(?=[^>]*\\sid\\s*=\\s*["']?${mark}["'\\s>])[^>]*>([^<]*)</script`, 'i')
  const data = element.exec(text)?.[1]
  if (data === undefined) throw new NotACopyError('The file has no copy in it')
  return data
}

function parseCopy(text: string, values: LegacyValues) {
  const data = findData(text.trim(), values.mark)
  let copy: unknown
  try {
    copy = JSON.parse(data)
  } catch (cause) {
    throw new NotACopyError('The data in the file cannot be read', { cause })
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
  const rejected: Rejection[] = []
  const { bookFields, dogEarFields } = values

  const bookFormat = { names: bookFields, translations: bookTranslations(values), shape: bookSchema.shape }
  const books = readRecords({
    records: oldBooks,
    read: (old) => readBook(old, bookFormat, values),
    report: (old, reason) =>
      rejected.push({ kind: 'book', id: toLabel(old[bookFields.id]), title: toLabel(old[bookFields.title]), reason }),
  })

  const bookIds = new Set<unknown>([...books.map(({ id }) => id), ...(knownBookIds ?? [])])
  const dogEarFormat = { names: dogEarFields, translations: dogEarTranslations(values), shape: dogEarSchema.shape }
  const dogEars = readRecords({
    records: oldDogEars,
    read: (old) => readDogEar(old, dogEarFormat, values, bookIds),
    report: (old, reason) => {
      const title = toLabel(old[dogEarFields.text]) || toLabel(old[dogEarFields.characterName])
      rejected.push({ kind: 'dogEar', id: toLabel(old[dogEarFields.id]), title, reason })
    },
  })

  const goals = readGoals(copy, values, rejected)
  const extra = readExtra(copy, values, rejected)
  const savedOn = copy[values.copyFields.savedOn]
  return {
    library: { books, dogEars, goals, extra },
    savedOn: typeof savedOn === 'string' && /^\d{4}-\d\d-\d\d$/.test(savedOn) ? savedOn : '',
    rejected,
  }
}

// ---- Writing ----

const toOld = <Ours extends string>(table: Readonly<Record<Ours, string>>, ours: Ours | undefined) =>
  ours === undefined ? undefined : table[ours]

/** With the old names, and without the fields that are not filled in. */
function rename(ours: Fields, names: Table): Fields {
  const filled = Object.entries(ours).filter(([, value]) => value !== undefined)
  return Object.fromEntries(filled.map(([name, value]) => [names[name] ?? name, value]))
}

/** What we could not translate when the copy was read. */
function parseLegacy(text: string | null | undefined): Fields {
  if (!text) return {}
  try {
    const fields: unknown = JSON.parse(text)
    if (isFields(fields)) return fields
  } catch {
    // Not written by readCopy. It goes along as it is.
  }
  return { legacy: text }
}

// In both of these our own fields stand last: a value chosen since then replaces the old one.
function writeBook({ legacy, customGenre, ...book }: Book, values: LegacyValues): Fields {
  const { genre, previousReads, spineColors } = book
  const translated = {
    ...book,
    authorGender: toOld(values.authorGenders, book.authorGender),
    genre: genre === 'other' ? (customGenre ?? '') : toOld(values.genres, genre),
    motif: toOld(values.motifs, book.motif),
    previousReads: previousReads?.map((reading) => rename(reading, values.previousReadFields)),
    spineColors: spineColors && rename(spineColors, values.spineColorFields),
  }
  return { ...parseLegacy(legacy), ...rename(translated, values.bookFields) }
}

function writeDogEar({ legacy, ...dogEar }: DogEar, values: LegacyValues): Fields {
  const translated = { ...dogEar, kind: values.dogEarKinds[dogEar.kind] }
  return { ...parseLegacy(legacy), ...rename(translated, values.dogEarFields) }
}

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
