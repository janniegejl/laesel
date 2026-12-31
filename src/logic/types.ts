import type { z } from 'zod'
import type { bookSchema, dogEarSchema, goalsSchema } from './schemas'

export type Book = z.infer<typeof bookSchema>
/** What may be saved. A display copy of one reading has a rereadNumber and would overwrite the book's dates. */
export type StoredBook = Book & { rereadNumber?: never }
export type DogEar = z.infer<typeof dogEarSchema>
export type Goals = z.infer<typeof goalsSchema>

/** Our name for a field of a book or a dog-ear. */
export type FieldName = keyof Book | keyof DogEar

export interface UserLibrary {
  books: Book[]
  dogEars: DogEar[]
  goals: Goals | null
  /** What else the copy held, as JSON text. */
  extra: string | null
}

/** Something in a copy that cannot come along. */
export interface Rejection {
  /** 'extra' is everything unknown outside the books, dog-ears and goals, taken together. */
  kind: 'book' | 'dogEar' | 'goal' | 'extra'
  /** For a goal the year, or the old name of the field when all of it is unusable. Empty for 'extra'. */
  id: string
  /** Enough for the user to recognise it: the title of a book, the start of the text of a dog-ear. */
  title: string
  reason:
    | 'invalid-id'
    | 'duplicate-id' // a later, different record has the same id
    | 'missing-title'
    | 'unknown-status'
    | 'unknown-kind'
    | 'missing-book'
    | 'empty'
    | 'invalid-value' // a goal, or the year of a goal
    | 'too-large'
  /** For 'too-large' the field that is over its limit. */
  field?: FieldName
}

/**
 * A field we know, or one entry of a list in it, whose value cannot be used. It does not show in the app,
 * but it is kept in `legacy` and comes along in the next copy.
 */
export interface SetAside {
  /** The book or dog-ear, which itself is accepted. */
  id: string
  /** As in Rejection. */
  title: string
  field: FieldName
}

type FieldNames<Fields> = Readonly<Record<keyof Fields, string>>
type Codes<Code extends string | undefined> = Readonly<Record<NonNullable<Code>, string>>

/** The Danish names and values of the old copy format: from ours to the old one. */
export interface LegacyValues {
  /** The outer field, and the id in the html copy, that shows that a file is a copy. */
  mark: string
  copyFields: FieldNames<Record<'savedOn' | 'books' | 'dogEars' | 'currentGoal' | 'goalsByYear', unknown>>
  bookFields: FieldNames<Omit<Book, 'customGenre' | 'legacy'>>
  dogEarFields: FieldNames<Omit<DogEar, 'legacy'>>
  previousReadFields: FieldNames<Record<'started' | 'finished', unknown>>
  sizeFields: FieldNames<Record<'w' | 'h' | 'd', unknown>>
  spineColorFields: FieldNames<Record<'text' | 'stripe', unknown>>
  authorGenders: Codes<Book['authorGender']>
  genres: Codes<Exclude<Book['genre'], 'other'>>
  motifs: Codes<Book['motif']>
  /** The one value of the old field "source" that has a box of its own. */
  librarySource: string
  dogEarKinds: Codes<DogEar['kind']>
  /** The words on the page that the html copy shows. */
  page: {
    title: string
    savedFrom: string
    books: string
    quotes: string
    notes: string
    characterNotes: string
    summary: string
    review: string
    quotesHeading: string
    notesHeading: string
    charactersHeading: string
    pageNumber: string
    pages: string
    read: string
    readAgain: string
    reading: string
    want: string
    months: readonly string[]
  }
}
