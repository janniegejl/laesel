// Translates one book or dog-ear between the old copy format and ours, field by field. What cannot be
// used is kept as JSON text in `legacy` under its old name, and joined with our fields when a copy is written.
import type { z } from 'zod'
import { bookSchema, dogEarSchema, idSchema, previousReadSchema } from './schemas'
import type { Book, DogEar, FieldName, LegacyValues } from './types'

/**
 * A parsed JSON object. New ones are only made with fromEntries or spread, never with fields[name] = value:
 * then a name such as __proto__ in a file is a field like any other.
 */
export type Fields = Record<string, unknown>

/** The name in `legacy` for what a newer version of the app has written, with our names. */
export const NEWER = 'laeselNewer'

type Table<Name extends string = string> = Readonly<Record<Name, string>>

export const isFields = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** From the old name or value to ours. */
export const toOurs = <Name extends string>(table: Table<Name>, old: unknown) =>
  (Object.keys(table) as Name[]).find((ours) => table[ours] === old)

// ---- Reading ----

/** What the old app does with +x || 0. Text without a number in it is left as it is, so it is not lost. */
export function toNumber(old: unknown): unknown {
  if (typeof old !== 'string' && old !== null) return old
  const number = Number(old)
  return Number.isNaN(number) ? old : number
}

/** A title such as 1984 may stand in the file as a number. */
export const toText = (old: unknown) => (typeof old === 'number' && Number.isFinite(old) ? String(old) : old)

/** One old value, divided into what we can use and what goes to `legacy`. */
interface Divided {
  usable?: unknown
  kept?: unknown
  /** How many values, or entries of a list, the user will no longer see. */
  setAside: number
}

type Divide = (old: unknown) => Divided

const firstTooLarge = (error: z.ZodError) => error.issues.find(({ code }) => code === 'too_big')

/** A single value. One over a limit counts as usable, so that the whole record is refused later. */
function divideValue(schema: z.ZodType, translate: (old: unknown) => unknown = (old) => old): Divide {
  return (old) => {
    const ours = translate(old)
    const { error } = schema.safeParse(ours)
    return !error || firstTooLarge(error) ? { usable: ours, setAside: 0 } : { kept: old, setAside: 1 }
  }
}

/** A list. Only the entries we cannot use are set aside. */
function divideList(schema: z.ZodType, translate: (old: unknown) => unknown = (old) => old): Divide {
  return (old) => {
    if (!Array.isArray(old)) return { kept: old, setAside: 1 }
    const entries = (old as unknown[]).map((entry) => ({ entry, result: schema.safeParse(translate(entry)) }))
    const kept = entries.filter(({ result }) => !result.success).map(({ entry }) => entry)
    const usable = entries.filter(({ result }) => result.success).map(({ result }) => result.data)
    return { usable, ...(kept.length > 0 && { kept }), setAside: kept.length }
  }
}

/** An object inside a field. Names in it that we do not know are kept, and the rest is used if it is complete. */
function divideObject(schema: z.ZodType, names: Table): Divide {
  return (old) => {
    if (!isFields(old)) return { kept: old, setAside: 1 }
    const entries = Object.entries(old).map(([oldName, value]) => ({ oldName, name: toOurs(names, oldName), value }))
    const known = entries.flatMap(({ name, value }) => (name === undefined ? [] : [[name, value] as const]))
    const unknown = entries.filter(({ name }) => name === undefined).map(({ oldName, value }) => [oldName, value])
    const ours = Object.fromEntries(known)
    if (!schema.safeParse(ours).success) return { kept: old, setAside: 1 }
    return { usable: ours, ...(unknown.length > 0 && { kept: Object.fromEntries(unknown) as Fields }), setAside: 0 }
  }
}

function toGenre(old: unknown, genres: LegacyValues['genres']): string | undefined {
  return toOurs(genres, old) ?? (typeof old === 'string' ? 'other' : undefined)
}

/** An entry with a name we do not know becomes undefined, and is set aside as a whole. */
function toPreviousRead(old: unknown, names: Table): unknown {
  if (!isFields(old)) return undefined
  const entries = Object.entries(old).map(([oldName, value]) => [toOurs(names, oldName), value] as const)
  return entries.some(([name]) => name === undefined) ? undefined : Object.fromEntries(entries)
}

export interface Format {
  /** From our names to the old ones. */
  names: Table
  shape: Readonly<Record<string, z.ZodType>>
  /** The fields that are more than a value to take over as it is. */
  special: ReadonlyMap<string, Divide>
}

/** Empty is no. Any other note from the old app is neither, and is kept without a word about it. */
function divideSource(librarySource: string): Divide {
  return (old) => {
    if (old === librarySource) return { usable: true, setAside: 0 }
    return old === '' ? { usable: false, setAside: 0 } : { kept: old, setAside: 0 }
  }
}

/** A no is only written where the old field has nothing else in it, or a note from the old app would be lost. */
function toSource(isLibraryBook: boolean | undefined, legacy: string | undefined, librarySource: string) {
  if (isLibraryBook) return librarySource
  const { source = librarySource } = parseLegacy(legacy)
  return isLibraryBook === false && source === librarySource ? '' : undefined
}

export function bookFormat(values: LegacyValues): Format {
  const { shape } = bookSchema
  const special = new Map<string, Divide>([
    ['title', divideValue(shape.title, toText)],
    ['rating', divideValue(shape.rating, toNumber)],
    ['pages', divideValue(shape.pages, toNumber)],
    ['currentPage', divideValue(shape.currentPage, toNumber)],
    ['authorGender', divideValue(shape.authorGender, (old) => toOurs(values.authorGenders, old))],
    ['genre', divideValue(shape.genre, (old) => toGenre(old, values.genres))],
    ['motif', divideValue(shape.motif, (old) => toOurs(values.motifs, old))],
    ['previousReads', divideList(previousReadSchema, (old) => toPreviousRead(old, values.previousReadFields))],
    // Only one value of the old field means something here. The others are kept as they are.
    ['isLibraryBook', divideSource(values.librarySource)],
    ['companionIds', divideList(idSchema)],
    ['excludedCompanionIds', divideList(idSchema)],
    ['spineColors', divideObject(shape.spineColors, values.spineColorFields)],
    ['size', divideObject(shape.size, values.sizeFields)],
  ])
  return { names: values.bookFields, shape, special }
}

export function dogEarFormat(values: LegacyValues): Format {
  const { shape } = dogEarSchema
  const special = new Map<string, Divide>([
    ['text', divideValue(shape.text, toText)],
    ['characterName', divideValue(shape.characterName, toText)],
    ['page', divideValue(shape.page, toNumber)],
    ['kind', divideValue(shape.kind, (old) => toOurs(values.dogEarKinds, old))],
  ])
  return { names: values.dogEarFields, shape, special }
}

export interface TranslatedRecord {
  fields: Fields
  /** The known fields that went to `legacy`, once for each entry of a list. */
  setAside: FieldName[]
}

export function translateRecord(old: Fields, { names, shape, special }: Format): TranslatedRecord {
  const fields: [string, unknown][] = []
  const legacy: [string, unknown][] = []
  const setAside: FieldName[] = []
  for (const [oldName, value] of Object.entries(old)) {
    const name = toOurs(names, oldName)
    const schema = name === undefined ? undefined : shape[name]
    if (name === undefined || !schema) {
      legacy.push([oldName, value])
      continue
    }
    const divided = (special.get(name) ?? divideValue(schema))(value)
    if (Object.hasOwn(divided, 'usable')) fields.push([name, divided.usable])
    if (Object.hasOwn(divided, 'kept')) legacy.push([oldName, divided.kept])
    setAside.push(...Array.from({ length: divided.setAside }, () => name as FieldName))
  }
  const newer = old[NEWER]
  const isMissing = (name: string) => Object.hasOwn(shape, name) && !fields.some(([ours]) => ours === name)
  if (isFields(newer)) setAside.push(...(Object.keys(newer).filter(isMissing) as FieldName[]))
  if (legacy.length > 0) fields.push(['legacy', JSON.stringify(Object.fromEntries(legacy))])
  return { fields: Object.fromEntries(fields), setAside }
}

/** The field that is over a limit. The user knows only one field for the genre. */
export function tooLargeField(error: z.ZodError): FieldName | undefined {
  const field = firstTooLarge(error)?.path[0] as FieldName | undefined
  return field === 'customGenre' ? 'genre' : field
}

// ---- Writing ----

const toOld = <Ours extends string>(table: Table<Ours>, ours: Ours | undefined) =>
  ours === undefined ? undefined : table[ours]

/** With the old names, and without the fields that are not filled in. */
export function rename(ours: Fields, names: Table): Fields {
  const filled = Object.entries(ours).filter(([, value]) => value !== undefined)
  return Object.fromEntries(filled.map(([name, value]) => [names[name] ?? name, value]))
}

/** What we could not translate when the copy was read. */
export function parseLegacy(text: string | null | undefined): Fields {
  if (!text) return {}
  try {
    const fields: unknown = JSON.parse(text)
    if (isFields(fields)) return fields
  } catch {
    // Not written by readCopy. It goes along as it is.
  }
  return { legacy: text }
}

/** A value the user has chosen since then replaces the old one, but the rest of a list or an object stays. */
function join(kept: unknown, ours: unknown): unknown {
  if (Array.isArray(kept) && Array.isArray(ours)) return [...(ours as unknown[]), ...(kept as unknown[])]
  return isFields(kept) && isFields(ours) ? { ...kept, ...ours } : ours
}

function joinLegacy(text: string | undefined, ours: Fields): Fields {
  const legacy = parseLegacy(text)
  const joined = Object.entries(ours).map(([name, value]) => [
    name,
    Object.hasOwn(legacy, name) ? join(legacy[name], value) : value,
  ])
  return { ...legacy, ...(Object.fromEntries(joined) as Fields) }
}

export function writeBook({ legacy, customGenre, ...book }: Book, values: LegacyValues): Fields {
  const { genre, previousReads, spineColors, size } = book
  const translated = {
    ...book,
    authorGender: toOld(values.authorGenders, book.authorGender),
    genre: genre === 'other' ? (customGenre ?? '') : toOld(values.genres, genre),
    motif: toOld(values.motifs, book.motif),
    isLibraryBook: toSource(book.isLibraryBook, legacy, values.librarySource),
    previousReads: previousReads?.map((reading) => rename(reading, values.previousReadFields)),
    spineColors: spineColors && rename(spineColors, values.spineColorFields),
    size: size && rename(size, values.sizeFields),
  }
  return joinLegacy(legacy, rename(translated, values.bookFields))
}

export function writeDogEar({ legacy, ...dogEar }: DogEar, values: LegacyValues): Fields {
  const translated = { ...dogEar, kind: values.dogEarKinds[dogEar.kind] }
  return joinLegacy(legacy, rename(translated, values.dogEarFields))
}
