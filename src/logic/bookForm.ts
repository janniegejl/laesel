// What stands in the fields of the book form, what is wrong with it, and what it changes in the stored book.
// The rule behind all of it: a field she has not touched is never sent, never corrected and never complained about.
import { validateDates, type DateProblem } from './dates'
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
  motif: NonNullable<StoredBook['motif']>
  status: StoredBook['status']
  /** 0 for none. */
  rating: number
  isFavorite: boolean
  isAudiobook: boolean
  isBookClub: boolean
  pages: string
  currentPage: string
  /** One of our genres, or customGenreValue of the user's own words. */
  genre: string
  started: string
  finished: string
  /** `finished` is only a year. */
  knowsOnlyYear: boolean
  summary: string
  review: string
}
export type FormField = keyof FormValues

/** What has been written without being saved. Keep it to open the form again as it was. */
export interface BookDraft {
  values: FormValues
  /** What stood in the form before she wrote, so it is known which fields she has touched. */
  before: FormValues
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
const isWholeDate = (value: string) => value.length > 4

/** What stands in the form for a stored book, or an empty form. */
export function toFormValues(book?: StoredBook): FormValues {
  const { started = '', finished = '', genre = '', customGenre = '' } = book ?? {}
  return {
    title: book?.title ?? '',
    author: book?.author ?? '',
    country: book?.country ?? '',
    authorGender: book?.authorGender ?? '',
    color: (book?.color ?? '').toLowerCase(),
    motif: book?.motif ?? 'auto',
    status: book?.status ?? 'reading',
    rating: book?.rating ?? 0,
    isFavorite: book?.isFavorite ?? false,
    isAudiobook: book?.isAudiobook ?? false,
    isBookClub: book?.isBookClub ?? false,
    pages: numberText(book?.pages),
    currentPage: numberText(book?.currentPage),
    genre: genre === 'other' ? customGenreValue(customGenre) : genre,
    // A date field cannot show a year alone. It counts as untouched, so the year is kept.
    started: isWholeDate(started) ? started : '',
    finished,
    knowsOnlyYear: finished !== '' && !isWholeDate(finished),
    summary: book?.summary ?? '',
    review: book?.review ?? '',
  }
}

export function newDraft(book: StoredBook | undefined, today: string): BookDraft {
  const before = { ...toFormValues(book), ...(!book && { started: today }) }
  return { values: { ...before }, before }
}

export const isDraftDirty = ({ values, before }: BookDraft) =>
  (Object.keys(before) as FormField[]).some((field) => values[field] !== before[field])

/** After a change on another device: fields she has not touched follow it, and what she has written stays. */
export function followBook({ values, before }: BookDraft, book: StoredBook): BookDraft {
  const isTouched = (field: FormField) => values[field] !== before[field]
  // These two are one field in the form.
  const isFinishTouched = isTouched('finished') || isTouched('knowsOnlyYear')
  const mayFollow = (field: FormField) =>
    field === 'finished' || field === 'knowsOnlyYear' ? !isFinishTouched : !isTouched(field)
  const news = Object.fromEntries(
    Object.entries(toFormValues(book)).filter(([field]) => mayFollow(field as FormField)),
  ) as Partial<FormValues>
  return { values: { ...values, ...news }, before: { ...before, ...news } }
}

/** The form against the book as it is stored now. Without a book it is a new one. */
export interface FormToCheck {
  values: FormValues
  book: StoredBook | undefined
  today: string
}

const TEXT_LIMITS = {
  title: LIMITS.title,
  author: LIMITS.shortText,
  country: LIMITS.shortText,
  summary: LIMITS.longText,
  review: LIMITS.longText,
} as const
const TEXT_FIELDS = Object.keys(TEXT_LIMITS) as (keyof typeof TEXT_LIMITS)[]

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

function dateProblem({ values, book, today }: FormToCheck): FormProblem | undefined {
  const { status, started, finished, knowsOnlyYear } = values
  if (status === 'want') return undefined
  if (knowsOnlyYear && !finished.trim()) return { kind: 'invalid-year' }
  const stored = toFormValues(book)
  const isTouched = !book || (['status', 'started', 'finished'] as const).some((name) => values[name] !== stored[name])
  if (!isTouched) return undefined
  const wasRead = book?.status === 'read'
  const kind = validateDates({ started, finished: finished.trim(), status, today, wasRead })
  return kind === 'ok' ? undefined : { kind }
}

/** What keeps the form from being saved. Only in what she has touched, except that a title is always needed. */
export function findProblems(form: FormToCheck): FormProblems {
  const { values, book } = form
  const stored = toFormValues(book)
  const problems: FormProblems = {}
  const add = (field: FormField, problem: FormProblem | undefined) => {
    if (problem) problems[field] = problem
  }
  for (const field of TEXT_FIELDS) {
    if (values[field] !== stored[field]) add(field, textProblem(values[field], TEXT_LIMITS[field]))
  }
  if (!values.title.trim()) add('title', { kind: 'missing-title' })
  for (const field of ['pages', 'currentPage'] as const) {
    if (values[field] !== stored[field]) add(field, pageProblem(values[field]))
  }
  add('finished', dateProblem(form))
  return problems
}

const textOf = (value: string) => value.trim() || undefined
const numberOf = (value: string) => (value.trim() ? Number(value) : undefined)

function datesToSave({ values, book, today }: FormToCheck): Pick<StoredBook, 'started' | 'finished'> {
  const stored = toFormValues(book)
  const isNewStatus = !book || values.status !== book.status
  if (values.status === 'want') return isNewStatus ? {} : { started: book.started, finished: book.finished }
  // A book that has just been read gets a date. One that was read before may be without.
  const finished = textOf(values.finished) ?? (isNewStatus && values.status === 'read' ? today : undefined)
  return {
    started: values.started === stored.started ? book?.started : textOf(values.started),
    finished: values.finished === stored.finished && !isNewStatus ? book.finished : finished,
  }
}

function genreToSave(value: string): Pick<StoredBook, 'genre' | 'customGenre'> {
  const customGenre = customGenreOf(value)
  if (customGenre !== null) return { genre: 'other', customGenre }
  return { genre: (value || undefined) as StoredBook['genre'], customGenre: undefined }
}

/**
 * Only the fields that become different from the stored book. One that she has emptied is undefined, which
 * removes it. Use it when findProblems finds nothing.
 */
export function changesToSave(form: FormToCheck): Partial<StoredBook> {
  const { values, book } = form
  const stored = toFormValues(book)
  const ifTouched = <Field extends FormField & keyof StoredBook>(field: Field, value: StoredBook[Field] | undefined) =>
    values[field] === stored[field] ? book?.[field] : value
  const wanted: Partial<StoredBook> = {
    title: ifTouched('title', textOf(values.title)),
    author: ifTouched('author', textOf(values.author)),
    country: ifTouched('country', textOf(values.country)),
    authorGender: ifTouched('authorGender', values.authorGender || undefined),
    color: ifTouched('color', textOf(values.color)),
    motif: ifTouched('motif', values.motif === 'auto' ? undefined : values.motif),
    status: values.status,
    rating: ifTouched('rating', values.rating || undefined),
    isFavorite: ifTouched('isFavorite', values.isFavorite),
    isAudiobook: ifTouched('isAudiobook', values.isAudiobook),
    isBookClub: ifTouched('isBookClub', values.isBookClub),
    pages: ifTouched('pages', numberOf(values.pages)),
    currentPage: ifTouched('currentPage', numberOf(values.currentPage)),
    ...(values.genre === stored.genre
      ? { genre: book?.genre, customGenre: book?.customGenre }
      : genreToSave(values.genre)),
    ...{ started: undefined, finished: undefined, ...datesToSave(form) },
    summary: ifTouched('summary', textOf(values.summary)),
    review: ifTouched('review', textOf(values.review)),
  }
  // Empty and missing look the same to her, so going from one to the other is no change.
  const isChanged = ([field, value]: [string, unknown]) => (value ?? '') !== (book?.[field as keyof StoredBook] ?? '')
  return Object.fromEntries(Object.entries(wanted).filter(isChanged))
}
