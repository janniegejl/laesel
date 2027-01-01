// What stands in the fields of the book form, what is wrong with it, and what it changes in the stored book.
// The form is a picture of the book from when it was opened. Two rules are behind all of it: a field she has not
// touched is never sent, never corrected and never complained about, and what she has touched is saved as it is shown.
import { isOnlyYear, isWholeDate, validateDates, type DateField, type DateProblem } from './dates'
import { LIMITS } from './limits'
import type { StoredBook } from './types'

/** As they stand in the form, so text also for numbers and dates. Empty when there is nothing. */
export interface FormValues {
  title: string
  author: string
  country: string
  authorGender: NonNullable<StoredBook['authorGender']>
  /** Empty for a colour that is chosen by itself. */
  color: string
  /** Her own picture of the cover, or empty. */
  coverPhoto: string
  motif: NonNullable<StoredBook['motif']>
  status: StoredBook['status']
  /** 0 for none. */
  rating: number
  isFavorite: boolean
  isAudiobook: boolean
  isBookClub: boolean
  readBefore: boolean
  isLibraryBook: boolean
  isEbook: boolean
  isOwnBook: boolean
  isBorrowed: boolean
  pages: string
  currentPage: string
  /** One of our genres, or customGenreValue of the user's own words. */
  genre: string
  /** Can be only a year from the old app. A date field cannot show that, so the form tells it beside the field. */
  started: string
  finished: string
  /** `finished` is only a year. */
  knowsOnlyYear: boolean
  summary: string
  review: string
  /** The ids of the books she has chosen or said no to as companions, with a space between. */
  companionsAdded: string
  companionsRemoved: string
}
export type FormField = keyof FormValues
type StringField = { [Field in FormField]: string extends FormValues[Field] ? Field : never }[FormField]
/** Where she writes freely. A new field with text is one of these, unless it is named here because it has its own rules. */
export type TextFormField = Exclude<
  StringField,
  'color' | 'coverPhoto' | 'pages' | 'currentPage' | 'genre' | DateField | CompanionField
>
/** What is not saved field by field, but together with others. */
type CompanionField = 'companionsAdded' | 'companionsRemoved'
type JointField = 'status' | 'genre' | 'knowsOnlyYear' | DateField | CompanionField

type Dates = Pick<FormValues, DateField>
export const DATES: readonly DateField[] = ['started', 'finished']

/** What has been written without being saved. Keep it to open the form again as it was. */
export interface BookDraft {
  values: FormValues
  /** What the form opened with. A field is touched when it is different from this. */
  before: FormValues
  /** Not for a book that is stored, also when that book has been deleted since. */
  isNew: boolean
  /** The dates that came with a status and not from her, so they go away with it again. */
  filledIn: readonly DateField[]
  /** The browser gives a half written date as empty. This is what stood there before. */
  lastWhole: Dates
  /** What was taken out of the fields by switching between date and year, to bring it back when she switches again. */
  switchedAway: Dates
}

export type FormProblem =
  | { kind: 'missing-title' | 'not-a-whole-number' | 'unfinished-date' | DateProblem }
  | { kind: 'too-high'; limit: number }
  | { kind: 'too-long'; limit: number; length: number }
export type FormProblems = Partial<Record<FormField, FormProblem>>

const CUSTOM = 'custom:'
export const customGenreValue = (words: string) => `${CUSTOM}${words}`
/** Null for one of our own genres. */
export const customGenreOf = (value: string) => (value.startsWith(CUSTOM) ? value.slice(CUSTOM.length) : null)

/** The old app saved 0 for a number that was not filled in, and showed it as empty. */
const numberText = (value: number | undefined) => (value ? String(value) : '')

/** What stands in the form for a stored book, or an empty form. */
export function toFormValues(book?: StoredBook): FormValues {
  const { started = '', finished = '', genre = '', customGenre = '' } = book ?? {}
  return {
    title: book?.title ?? '',
    author: book?.author ?? '',
    country: book?.country ?? '',
    authorGender: book?.authorGender ?? '',
    color: (book?.color ?? '').toLowerCase(),
    coverPhoto: book?.coverPhoto ?? '',
    motif: book?.motif ?? 'auto',
    status: book?.status ?? 'reading',
    rating: book?.rating ?? 0,
    isFavorite: book?.isFavorite ?? false,
    isAudiobook: book?.isAudiobook ?? false,
    isBookClub: book?.isBookClub ?? false,
    readBefore: book?.readBefore ?? false,
    isLibraryBook: book?.isLibraryBook ?? false,
    isEbook: book?.isEbook ?? false,
    isOwnBook: book?.isOwnBook ?? false,
    isBorrowed: book?.isBorrowed ?? false,
    pages: numberText(book?.pages),
    currentPage: numberText(book?.currentPage),
    genre: genre === 'other' ? customGenreValue(customGenre) : genre,
    started,
    finished,
    knowsOnlyYear: isOnlyYear(finished),
    summary: book?.summary ?? '',
    review: book?.review ?? '',
    companionsAdded: '',
    companionsRemoved: '',
  }
}

/** What the cover and the figures of Bogholderi are made from, in the order of the form. */
const DETAILS = ['coverPhoto', 'summary', 'rating', 'finished', 'pages', 'genre', 'country', 'authorGender'] as const
export type Detail = (typeof DETAILS)[number]

/** Those she has not filled in. A book she has listened to has no pages to give. */
export const missingDetails = (values: FormValues): Detail[] =>
  DETAILS.filter((field) => !values[field] && !(field === 'pages' && values.isAudiobook))

export function newDraft(book: StoredBook | undefined, today: string): BookDraft {
  const before = { ...toFormValues(book), ...(!book && { started: today }) }
  const { started, finished } = before
  const nothing = { started: '', finished: '' }
  return {
    values: { ...before },
    before,
    isNew: !book,
    filledIn: [],
    lastWhole: { started, finished },
    switchedAway: nothing,
  }
}

const isTouched = ({ values, before }: BookDraft, field: FormField) => values[field] !== before[field]

export const isDraftDirty = (draft: BookDraft) =>
  (Object.keys(draft.before) as FormField[]).some((field) => isTouched(draft, field))

const setDate = (draft: BookDraft, field: DateField, value: string): BookDraft => ({
  ...draft,
  values: { ...draft.values, [field]: value },
  lastWhole: { ...draft.lastWhole, [field]: value },
  switchedAway: { ...draft.switchedAway, [field]: '' },
})

/** She has written in a date field. `isHalf` when the browser gives it as empty because it is not finished. */
export function writeDate(draft: BookDraft, field: DateField, value: string, isHalf: boolean): BookDraft {
  // The field was empty already, so she has not removed the year that stands beside it.
  if (field === 'started' && !value && isOnlyYear(draft.values.started)) return draft
  if (isHalf) return { ...draft, values: { ...draft.values, [field]: value } }
  const written = { ...setDate(draft, field, value), filledIn: draft.filledIn.filter((name) => name !== field) }
  // While she types a year, the date it was taken from can still come back.
  const isYear = field === 'finished' && draft.values.knowsOnlyYear
  return isYear ? { ...written, switchedAway: draft.switchedAway } : written
}

/**
 * The browser tells when the first part of a date is removed, but not when the last one is. Then the field is empty
 * and no longer half written, and that is what she wants.
 */
export function settleDates(draft: BookDraft, unfinished: readonly DateField[]): BookDraft {
  const isCleared = (field: DateField) =>
    !draft.values[field] && draft.lastWhole[field] !== '' && !unfinished.includes(field)
  return DATES.filter(isCleared).reduce((next, field) => writeDate(next, field, '', false), draft)
}

/**
 * Fills in today where the new status needs a date, and takes away what an earlier choice filled in. Her own dates
 * are not cleared for a book that is only wished for, so she can change her mind until she saves.
 */
export function chooseStatus(
  draft: BookDraft,
  status: StoredBook['status'],
  { today, unfinished }: { today: string; unfinished: readonly DateField[] },
): BookDraft {
  const cleared = draft.filledIn.reduce((next, field) => setDate(next, field, ''), draft)
  const knowsOnlyYear = draft.values.knowsOnlyYear && !draft.filledIn.includes('finished')
  const next = { ...cleared, values: { ...cleared.values, status, knowsOnlyYear }, filledIn: [] }
  if (!draft.isNew && status === draft.before.status) return next
  const fillIn = (field: DateField): BookDraft =>
    next.values[field] || unfinished.includes(field) ? next : { ...setDate(next, field, today), filledIn: [field] }
  if (status === 'reading') return fillIn('started')
  return status === 'read' && !knowsOnlyYear ? fillIn('finished') : next
}

/** From the finish date to only its year, or back again. */
export function switchYear(draft: BookDraft, unfinished: readonly DateField[] = []): BookDraft {
  const { values, before, lastWhole, switchedAway, isNew } = draft
  const knowsOnlyYear = !values.knowsOnlyYear
  const year = lastWhole.finished.trim().slice(0, 4)
  // A year has no date, unless she wrote a whole one there, or it is the year of the date that stood here before.
  const isItsDate = (value: string) => isWholeDate(value) && value.startsWith(year)
  const date = (year && [lastWhole.finished.trim(), switchedAway.finished].find(isItsDate)) || ''
  const finished = knowsOnlyYear ? year || switchedAway.finished : date
  // Someone who only knows the year did not begin a new book today.
  const losesStart = knowsOnlyYear && isNew && values.started === before.started
  const next = setDate({ ...draft, values: { ...values, knowsOnlyYear } }, 'finished', finished)
  const startToBringBack = knowsOnlyYear || unfinished.includes('started') ? '' : switchedAway.started
  const started = losesStart ? '' : values.started || startToBringBack
  return {
    ...(started === values.started ? next : setDate(next, 'started', started)),
    switchedAway: { started: losesStart ? values.started : '', finished: lastWhole.finished },
  }
}

/** To keep when she leaves the form. What is only half written cannot be read, so it is as it was before that. */
export function draftToKeep(draft: BookDraft, unfinished: readonly DateField[]): BookDraft {
  const { values, lastWhole, switchedAway } = draft
  // She had begun to write the date of a year.
  const hadYear = !values.knowsOnlyYear && !lastWhole.finished && switchedAway.finished
  const kept = unfinished.includes('finished') && hadYear ? switchYear(draft) : draft
  return { ...kept, values: { ...kept.values, ...kept.lastWhole } }
}

const isHers = (draft: BookDraft, field: FormField) => draft.isNew || isTouched(draft, field)
const isDateHers = (draft: BookDraft, field: DateField) =>
  isHers(draft, field) || (field === 'finished' && isTouched(draft, 'knowsOnlyYear'))
/** The dates do not count for a book that was a wish and still is. */
const isReadingTouched = (draft: BookDraft) =>
  isHers(draft, 'status') || (draft.values.status !== 'want' && DATES.some((field) => isDateHers(draft, field)))

const TEXT_LIMITS = {
  title: LIMITS.title,
  author: LIMITS.shortText,
  country: LIMITS.shortText,
  summary: LIMITS.longText,
  review: LIMITS.longText,
} as const satisfies Record<TextFormField, number>
const TEXT_FIELDS = Object.keys(TEXT_LIMITS) as TextFormField[]

/** Length counts as the database does, where an emoji is two. */
function textProblem(value: string, limit: number): FormProblem | undefined {
  const { length } = value.trim()
  return length > limit ? { kind: 'too-long', limit, length } : undefined
}

function pageProblem(value: string): FormProblem | undefined {
  const typed = value.trim()
  if (typed && !/^\d+$/.test(typed)) return { kind: 'not-a-whole-number' }
  return Number(typed) > LIMITS.pages ? { kind: 'too-high', limit: LIMITS.pages } : undefined
}

function dateProblems(draft: BookDraft, today: string): FormProblems {
  const { status, started, finished, knowsOnlyYear } = draft.values
  if (status === 'want' || !isReadingTouched(draft)) return {}
  const found = validateDates({ started, finished: finished.trim(), status, today })
  if (knowsOnlyYear && !finished.trim()) found.finished = 'invalid-year'
  const problems: FormProblems = {}
  for (const field of DATES) {
    const kind = found[field]
    if (kind && (kind !== 'invalid-year' || isDateHers(draft, field))) problems[field] = { kind }
  }
  return problems
}

/** What keeps the form from being saved. Only in what she has touched, except that a title is always needed. */
export function findProblems(draft: BookDraft, today: string): FormProblems {
  const { values } = draft
  const problems: FormProblems = dateProblems(draft, today)
  const add = (field: FormField, problem: FormProblem | undefined) => {
    if (problem && isTouched(draft, field)) problems[field] = problem
  }
  for (const field of TEXT_FIELDS) add(field, textProblem(values[field], TEXT_LIMITS[field]))
  for (const field of ['pages', 'currentPage'] as const) add(field, pageProblem(values[field]))
  if (!values.title.trim()) problems.title = { kind: 'missing-title' }
  return problems
}

const textOf = (value: string) => value.trim() || undefined
const numberOf = (value: string) => (value.trim() ? Number(value) : undefined)

function genreToSave(value: string): Pick<StoredBook, 'genre' | 'customGenre'> {
  const customGenre = customGenreOf(value)
  if (customGenre !== null) return { genre: 'other', customGenre }
  return { genre: (value || undefined) as StoredBook['genre'], customGenre: undefined }
}

/** A date that the form filled in itself gives way to one stored on another device meanwhile. */
function readingToSave(draft: BookDraft, book: StoredBook | undefined): Partial<StoredBook> {
  const { values, before, filledIn } = draft
  if (values.status === 'want') return { status: 'want', started: undefined, finished: undefined }
  const dateOf = (field: DateField) => {
    const stored = book?.[field]
    return filledIn.includes(field) && stored && stored !== before[field] ? stored : textOf(values[field])
  }
  const hers = DATES.filter((field) => isDateHers(draft, field))
  // A book that has become a wish on another device would hide the date she wrote.
  const isStatusSent = isHers(draft, 'status') || (book?.status === 'want' && hers.length > 0)
  return {
    ...(isStatusSent && { status: values.status }),
    ...Object.fromEntries(hers.map((field) => [field, dateOf(field)])),
  }
}

export const idsIn = (value: string): string[] => value.split(' ').filter(Boolean)

/** She has chosen a companion, or said no to one. */
export function writeCompanion(draft: BookDraft, id: string, isChosen: boolean): BookDraft {
  const { companionsAdded, companionsRemoved } = draft.values
  const without = (value: string) => idsIn(value).filter((one) => one !== id)
  const added = isChosen ? [...without(companionsAdded), id] : without(companionsAdded)
  const removed = isChosen ? without(companionsRemoved) : [...without(companionsRemoved), id]
  return {
    ...draft,
    values: { ...draft.values, companionsAdded: added.join(' '), companionsRemoved: removed.join(' ') },
  }
}

/** The two lists of the book, when she has chosen or said no to any. */
function companionsToSave(draft: BookDraft, book: StoredBook | undefined): Partial<StoredBook> {
  if (!isTouched(draft, 'companionsAdded') && !isTouched(draft, 'companionsRemoved')) return {}
  const added = idsIn(draft.values.companionsAdded)
  const removed = idsIn(draft.values.companionsRemoved)
  const merged = (before: readonly string[], more: string[], less: string[]) => {
    const ids = [...new Set([...before, ...more])].filter((id) => !less.includes(id))
    return ids.length > 0 ? ids : undefined
  }
  return {
    companionIds: merged(book?.companionIds ?? [], added, removed),
    excludedCompanionIds: merged(book?.excludedCompanionIds ?? [], removed, added),
  }
}

/**
 * Only what she has touched, and only where it is different from `book`, which is the book as it is stored now. One
 * that she has emptied is undefined, which removes it. Use it when findProblems finds nothing.
 */
export function changesToSave(draft: BookDraft, book: StoredBook | undefined): Partial<StoredBook> {
  const { values } = draft
  const fields = {
    title: textOf(values.title),
    author: textOf(values.author),
    country: textOf(values.country),
    authorGender: values.authorGender || undefined,
    color: textOf(values.color),
    coverPhoto: textOf(values.coverPhoto),
    motif: values.motif === 'auto' ? undefined : values.motif,
    rating: values.rating || undefined,
    isFavorite: values.isFavorite,
    isAudiobook: values.isAudiobook,
    isBookClub: values.isBookClub,
    readBefore: values.readBefore,
    isLibraryBook: values.isLibraryBook,
    isEbook: values.isEbook,
    isOwnBook: values.isOwnBook,
    isBorrowed: values.isBorrowed,
    pages: numberOf(values.pages),
    currentPage: numberOf(values.currentPage),
    summary: textOf(values.summary),
    review: textOf(values.review),
    // Without this a field that is forgotten here would be written on the page and never saved.
  } satisfies Partial<StoredBook> & Record<Exclude<FormField, JointField>, unknown>
  const wanted: Partial<StoredBook> = {
    ...Object.fromEntries(Object.entries(fields).filter(([field]) => isTouched(draft, field as keyof typeof fields))),
    ...(isTouched(draft, 'genre') && genreToSave(values.genre)),
    ...(isReadingTouched(draft) && readingToSave(draft, book)),
    ...companionsToSave(draft, book),
  }
  // Empty and missing look the same to her, so going from one to the other is no change.
  // A list is the same when what is in it is, so lists are compared as text.
  const isChanged = ([field, value]: [string, unknown]) =>
    JSON.stringify(value ?? '') !== JSON.stringify(book?.[field as keyof StoredBook] ?? '')
  return Object.fromEntries(Object.entries(wanted).filter(isChanged))
}
