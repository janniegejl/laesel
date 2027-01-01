// What a book, a dog-ear and the reading goals look like in the database.
// A field that is not filled in is left out. It is never undefined, which Firestore refuses.
import { z } from 'zod'
import { LIMITS } from './limits'

// Zod would otherwise try to make code from text, which the security headers in firebase.json refuse. It tries
// when the first schema is made, so this stands before them all.
z.config({ jitless: true })

/** Firestore reserves names such as __this__, and the old app kept its other data under "lists". */
export const idSchema = z.string().regex(/^(?!lists$)(?!__.*__$)[\w-]{1,80}$/)
/** Empty, only a year, or a whole date. */
const dateSchema = z.string().regex(/^(\d{4}(-\d\d-\d\d)?)?$/)
const colorSchema = z.string().regex(/^#[0-9a-f]{6}$/i)
export const previousReadSchema = z.strictObject({
  started: z.exactOptional(dateSchema),
  finished: z.exactOptional(dateSchema),
})
/**
 * Counts as firestore.rules does, where an emoji is two. Zod's own max() counts it as one, so the database
 * would refuse a text that the app had accepted.
 */
const textUpTo = (maximum: number) =>
  z.string().superRefine((text, context) => {
    if (text.length > maximum)
      context.addIssue({ code: 'too_big', origin: 'string', maximum, inclusive: true, input: text })
  })
const shortText = textUpTo(LIMITS.shortText)
const longText = textUpTo(LIMITS.longText)
const pageCount = z.number().min(0).max(LIMITS.pages)
const millimetres = z.number().min(0)
const timestamp = z.number().min(0)
const ids = z.array(idSchema).max(LIMITS.ids)
/** What the old app had that this one does not know, as JSON text with the old names. */
const legacy = textUpTo(LIMITS.legacy)

const optional = z.exactOptional

const bookFields = z.strictObject({
  id: idSchema,
  title: textUpTo(LIMITS.title).min(1),
  status: z.enum(['want', 'reading', 'read']),
  author: optional(shortText),
  authorGender: optional(z.enum(['woman', 'man', 'both', 'other', ''])),
  country: optional(shortText),
  genre: optional(
    z.enum([
      'novel',
      'shortStoryCollection',
      'shortStory',
      'graphicNovel',
      'nonfiction',
      'essays',
      'memoir',
      'drama',
      'childrensBook',
      'other',
      '',
    ]),
  ),
  /** The genre in the user's own words. Filled in when genre is "other", and only then. */
  customGenre: optional(shortText),
  rating: optional(z.int().min(0).max(LIMITS.rating)),
  pages: optional(pageCount),
  currentPage: optional(pageCount),
  started: optional(dateSchema),
  finished: optional(dateSchema),
  previousReads: optional(z.array(previousReadSchema).max(LIMITS.previousReads)),
  /** Also read once before the user began to use Læsel. */
  readBefore: optional(z.boolean()),
  isLibraryBook: optional(z.boolean()),
  isFavorite: optional(z.boolean()),
  isAudiobook: optional(z.boolean()),
  isBookClub: optional(z.boolean()),
  /** With isAudiobook: how it is read. Neither is paper. */
  isEbook: optional(z.boolean()),
  /** With isLibraryBook: where it is from. */
  isOwnBook: optional(z.boolean()),
  isBorrowed: optional(z.boolean()),
  summary: optional(longText),
  review: optional(longText),
  blurb: optional(longText),
  companionNotes: optional(longText),
  companionIds: optional(ids),
  excludedCompanionIds: optional(ids),
  /** Empty means that the cover gets its colour from the title and the author. */
  color: optional(z.union([z.literal(''), colorSchema])),
  motif: optional(
    z.enum(['sun', 'rainbow', 'waves', 'mountains', 'dots', 'sprout', 'door', 'moon', 'house', 'none', 'auto']),
  ),
  coverImage: optional(shortText),
  /** Her own picture of the cover, small enough to lie in the book itself. */
  coverPhoto: optional(textUpTo(LIMITS.photo).regex(/^(data:image\/jpeg;base64,[A-Za-z0-9+/]+=*)?$/)),
  /** Show the drawn cover even though there is a real one. */
  showDrawnCover: optional(z.boolean()),
  spineColors: optional(z.strictObject({ text: colorSchema, stripe: colorSchema })),
  /** Width, height and depth in millimetres. */
  size: optional(z.strictObject({ w: millimetres, h: millimetres, d: millimetres })),
  publisher: optional(shortText),
  published: optional(shortText),
  isbn: optional(shortText),
  addedAt: optional(timestamp),
  legacy: optional(legacy),
})

export const bookSchema = bookFields.refine(
  ({ genre, customGenre }) => (genre === 'other' ? Boolean(customGenre) : customGenre === undefined),
  { path: ['customGenre'], error: 'customGenre belongs to the genre "other"' },
)

export const dogEarSchema = z.strictObject({
  id: idSchema,
  bookId: idSchema,
  kind: z.enum(['quote', 'note', 'character']),
  characterName: optional(shortText),
  text: optional(longText),
  page: optional(pageCount),
  isFavorite: optional(z.boolean()),
  addedAt: optional(timestamp),
  legacy: optional(legacy),
})

const goal = z.int().min(LIMITS.goal.min).max(LIMITS.goal.max)
const goalYear = z
  .string()
  .regex(/^\d{4}$/)
  .refine((year) => Number(year) >= LIMITS.goalYear.min && Number(year) <= LIMITS.goalYear.max)

export const goalsSchema = z.strictObject({
  currentGoal: optional(goal),
  goalsByYear: optional(z.record(goalYear, goal)),
})
