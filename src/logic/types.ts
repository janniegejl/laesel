import type { z } from 'zod'
import type { bookSchema, dogEarSchema, goalsSchema } from './schemas'

export type Book = z.infer<typeof bookSchema>
export type DogEar = z.infer<typeof dogEarSchema>
export type Goals = z.infer<typeof goalsSchema>

export interface UserLibrary {
  books: Book[]
  dogEars: DogEar[]
  goals: Goals | null
  /** What else the copy held, as JSON text. */
  extra: string | null
}

/** Something in a copy that cannot come along. */
export interface Rejection {
  /** 'goal' is a yearly goal, or with the id "extra" the unknown parts outside books and dog-ears. */
  kind: 'book' | 'dogEar' | 'goal'
  id: string
  /** Enough for the user to recognise it: the title of a book, the start of the text of a dog-ear. */
  title: string
  reason:
    | 'invalid-id' // also an earlier record with the same id as a later, different one
    | 'missing-title'
    | 'unknown-status' // also an unknown kind of dog-ear
    | 'missing-book'
    | 'empty'
    | 'too-large'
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
  spineColorFields: FieldNames<Record<'text' | 'stripe', unknown>>
  authorGenders: Codes<Book['authorGender']>
  genres: Codes<Exclude<Book['genre'], 'other'>>
  motifs: Codes<Book['motif']>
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
