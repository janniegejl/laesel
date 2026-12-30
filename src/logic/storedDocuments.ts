// Reads what stands in the database. A newer version of the app can have written it: in another tab, or before a
// release was taken back. So this reads tolerantly: what it does not know is left out of what is shown, and comes
// along beside it. What the app writes itself must still fit the schemas.
import type { z } from 'zod'
import { isFields, NEWER, parseLegacy, type Fields } from './legacyFields'
import { bookSchema, dogEarSchema, goalsSchema } from './schemas'
import type { Book, DogEar, Goals } from './types'

interface StoredItem<Item> {
  /** For showing. A text or a list can be longer than this version may write. */
  item: Item
  /** The fields that this version cannot store as they are, with the values they have in the database. */
  newer: Fields
}

interface Kind<Item> {
  schema: z.ZodType<Item>
  shape: Readonly<Record<string, z.ZodType>>
  /** Without a value here that this version knows, it cannot be shown. */
  required: readonly string[]
}
const BOOK: Kind<Book> = { schema: bookSchema, shape: bookSchema.shape, required: ['id', 'title', 'status'] }
const DOG_EAR: Kind<DogEar> = { schema: dogEarSchema, shape: dogEarSchema.shape, required: ['id', 'bookId', 'kind'] }
const GOALS: Kind<Goals> = { schema: goalsSchema, shape: goalsSchema.shape, required: [] }

const pick = (fields: Fields, isWanted: (name: string) => boolean): Fields =>
  Object.fromEntries(Object.entries(fields).filter(([name]) => isWanted(name)))

/** Without some names in the object that lies at `path`. Everything else is the same as before. */
function withoutNames(value: unknown, path: readonly PropertyKey[], names: readonly string[]): unknown {
  const [next, ...rest] = path
  const change = (inner: unknown, at: number | string) => (at === next ? withoutNames(inner, rest, names) : inner)
  if (Array.isArray(value)) return value.map(change)
  if (!isFields(value)) return value
  if (next === undefined) return pick(value, (name) => !names.includes(name))
  return Object.fromEntries(Object.entries(value).map(([name, inner]) => [name, change(inner, name)]))
}

const isOnlyLong = (issue: z.core.$ZodIssue) =>
  issue.code === 'too_big' && ['string', 'array'].includes(issue.origin) && issue.path.length === 0

/** What can be shown of the value of one field. Empty when nothing can. */
function usableIn(value: unknown, schema: z.ZodType): [] | [unknown] {
  let known = value
  for (const issue of schema.safeParse(value).error?.issues ?? []) {
    if (issue.code === 'unrecognized_keys') known = withoutNames(known, issue.path, issue.keys)
    else if (!isOnlyLong(issue)) return []
  }
  return [known]
}

/** Her own words for a genre belong to "other", and only to that. */
function namesWithoutGenre({ genre, customGenre }: Fields): string[] {
  if (genre === 'other') return customGenre ? [] : ['genre']
  return ['customGenre']
}

/** Null when it cannot be shown at all. */
function readStored<Item>(data: unknown, { schema, shape, required }: Kind<Item>): StoredItem<Item> | null {
  const { data: whole } = schema.safeParse(data)
  if (whole) return { item: whole, newer: {} }
  if (!isFields(data)) return null
  const usable = Object.fromEntries(
    Object.entries(data).flatMap(([name, value]) => {
      const field = Object.hasOwn(shape, name) ? shape[name] : undefined
      return field ? usableIn(value, field).map((known) => [name, known] as const) : []
    }),
  )
  const left = namesWithoutGenre(usable)
  const item = pick(usable, (name) => !left.includes(name))
  if (!required.every((name) => Object.hasOwn(item, name))) return null
  const canBeStored = pickStorable(item, shape)
  const newer = pick(data, (name) => !Object.hasOwn(canBeStored, name) || canBeStored[name] !== data[name])
  return { item: item as Item, newer }
}

const pickStorable = (item: Fields, shape: Kind<unknown>['shape']) =>
  pick(item, (name) => shape[name]?.safeParse(item[name]).success === true)

export const readStoredBook = (data: unknown) => readStored(data, BOOK)
export const readStoredDogEar = (data: unknown) => readStored(data, DOG_EAR)
export const readStoredGoals = (data: unknown) => readStored(data, GOALS)

/** The part of a book on the shelf that this version could have written, to put her changes on top of. */
export const storableFields = (book: Book): Partial<Book> => pickStorable(book, BOOK.shape)

/**
 * As it stands in a copy: what this version cannot store lies in `legacy`, under the names of the database and
 * apart from the old names. Null when it cannot be shown, or when there is no room for it there.
 */
function toCopied<Item>(data: unknown, kind: Kind<Item>): Item | null {
  const stored = readStored(data, kind)
  if (!stored || Object.keys(stored.newer).length === 0) return stored && stored.item
  const { legacy, ...item } = pickStorable(stored.item as Fields, kind.shape)
  const earlier = parseLegacy(legacy as string | undefined)
  const before = isFields(earlier[NEWER]) ? earlier[NEWER] : {}
  const joined = JSON.stringify({ ...earlier, [NEWER]: { ...before, ...stored.newer } })
  return kind.schema.safeParse({ ...item, legacy: joined }).data ?? null
}
export const toCopiedBook = (data: unknown) => toCopied(data, BOOK)
export const toCopiedDogEar = (data: unknown) => toCopied(data, DOG_EAR)
