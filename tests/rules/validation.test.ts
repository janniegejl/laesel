// The rules must take everything the schemas take, so a save never fails without a reason the user can see.
// They must also refuse what the schemas refuse. docs/kontroller.md lists what the rules cannot see.
import type { RulesTestContext, RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { deleteField } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { LIMITS } from '../../src/data/collections'
import type { Book, DogEar } from '../../src/logic/types'
import { bookSchema, dogEarSchema, goalsSchema } from '../../src/logic/schemas'
import { book, dogEar, goals, expectAllowed, expectDenied, openDatabase, rules } from './database'

type Database = ReturnType<RulesTestContext['firestore']>
type Changes = Record<string, unknown>

/** Where each kind of document lies, the least it can hold, and the app's own schema for it. */
const kinds = {
  book: { path: 'books/book-1', base: { ...book }, schema: bookSchema },
  dogEar: { path: 'dogEars/dog-ear-1', base: { ...dogEar }, schema: dogEarSchema },
  goals: { path: 'settings/goals', base: { ...goals }, schema: goalsSchema },
}
type Kind = keyof typeof kinds

let environment: RulesTestEnvironment
/** Has none of the documents in `kinds`, so a write creates one. */
let newcomer: Database
/** Has one valid document of each kind, so a write changes it. */
let reader: Database

beforeAll(async () => {
  environment = await openDatabase('demo-rules-validation')
  newcomer = environment.authenticatedContext('newcomer').firestore()
  reader = environment.authenticatedContext('reader').firestore()
  await startOver()
})
afterAll(() => environment.cleanup())

async function startOver() {
  await environment.clearFirestore()
  await environment.withSecurityRulesDisabled(async (context) => {
    for (const { path, base } of Object.values(kinds)) await context.firestore().doc(`users/reader/${path}`).set(base)
  })
}

async function expectAccepted(kind: Kind, changes: Changes) {
  const { path, base, schema } = kinds[kind]
  const data = { ...base, ...changes }
  expect(schema.safeParse(data).error).toBeUndefined()
  await expectAllowed(newcomer.doc(`users/newcomer/${path}`).set(data))
  await newcomer.doc(`users/newcomer/${path}`).delete()
  await expectAllowed(reader.doc(`users/reader/${path}`).set(data))
}

async function expectRefused(kind: Kind, changes: Changes) {
  const { path, base, schema } = kinds[kind]
  const data = { ...base, ...changes }
  expect(schema.safeParse(data).success).toBe(false)
  await expectDenied(newcomer.doc(`users/newcomer/${path}`).set(data))
  await expectDenied(reader.doc(`users/reader/${path}`).set(data))
}

const text = (length: number) => 'x'.repeat(length)
/** One over the limit, though it is far under when each emoji counts as one. */
const tooManyWithEmoji = (limit: number) => `${'😀'.repeat(limit / 2)}x`
const ids = (count: number, length = 80) => Array.from({ length: count }, (_, n) => String(n).padStart(length, 'b'))
const readings = (count: number) => Array.from({ length: count }, () => ({ started: '2019-01-01', finished: '2019' }))

/** The fields that hold one of our own words. */
const { shape } = bookSchema
const choices: [Kind, string, readonly string[]][] = [
  ['book', 'status', shape.status.options],
  ['book', 'authorGender', shape.authorGender.unwrap().options],
  ['book', 'genre', shape.genre.unwrap().options],
  ['book', 'motif', shape.motif.unwrap().options],
  ['dogEar', 'kind', dogEarSchema.shape.kind.options],
]

/** Allowed, though some look like the reserved ones. */
const unusualIds = ['___', 'a__b__', '__a', 'b__', 'mylists', 'listsa', 'A-z_9', text(80)]

/** Every field, filled in. */
const fullBook = {
  ...book,
  status: 'read',
  author: 'Ditte Opdigtet',
  authorGender: 'woman',
  country: 'Danmark',
  genre: 'other',
  customGenre: 'Havnekrimi',
  rating: 5,
  pages: 312,
  currentPage: 312,
  started: '2026-01-02',
  finished: '2026-02-03',
  previousReads: readings(2),
  readBefore: true,
  isLibraryBook: true,
  isFavorite: true,
  isAudiobook: false,
  isBookClub: true,
  isEbook: true,
  isOwnBook: false,
  isBorrowed: false,
  summary: 'Et fyr, en storm og et brev.',
  review: 'God.',
  blurb: 'En dag går lyset ud.',
  companionNotes: 'Læs den ved havet.',
  companionIds: ids(3),
  excludedCompanionIds: ids(3),
  color: '#aB12f0',
  motif: 'waves',
  coverImage: 'cover-1',
  coverPhoto: 'data:image/jpeg;base64,AAAA',
  showDrawnCover: true,
  spineColors: { text: '#FFFFFF', stripe: '#c0ffee' },
  size: { w: 130, h: 210.5, d: 0 },
  publisher: 'Forlaget Findes Ikke',
  published: '2024',
  isbn: '978-0-00-000000-0',
  addedAt: 1_767_000_000_000,
  legacy: '{}',
}

/** The fields where the user can write anything. The others hold an id, a date, a colour or one of our own words. */
type FreeText<T> = Exclude<
  { [K in keyof T]-?: string extends T[K] ? K : never }[keyof T],
  'id' | 'bookId' | 'started' | 'finished' | 'color' | 'coverPhoto'
>
/** The picture is not free text, so it has its own tries. */
const photoOf = (length: number) => `data:image/jpeg;base64,${'A'.repeat(length - 23)}`
const TEXT_LIMITS = {
  book: {
    title: LIMITS.title,
    author: LIMITS.shortText,
    country: LIMITS.shortText,
    customGenre: LIMITS.shortText,
    coverImage: LIMITS.shortText,
    publisher: LIMITS.shortText,
    published: LIMITS.shortText,
    isbn: LIMITS.shortText,
    summary: LIMITS.longText,
    review: LIMITS.longText,
    blurb: LIMITS.longText,
    companionNotes: LIMITS.longText,
    legacy: LIMITS.legacy,
  },
  dogEar: { characterName: LIMITS.shortText, text: LIMITS.longText, legacy: LIMITS.legacy },
  // Without this a new text could be longer in the rules than in the schema, and no test would try it.
} satisfies { book: Record<FreeText<Book>, number>; dogEar: Record<FreeText<DogEar>, number> }

/** All texts of a book at their limit, made of one letter. An emoji counts as two, in the rules and the schemas. */
const longestTexts = (letter: string) =>
  Object.fromEntries(
    Object.entries(TEXT_LIMITS.book).map(([field, limit]) => [field, letter.repeat(limit / letter.length)]),
  )

const largestBook = (letter: string) => ({
  ...fullBook,
  ...longestTexts(letter),
  coverPhoto: photoOf(LIMITS.photo),
  rating: LIMITS.rating,
  pages: LIMITS.pages,
  currentPage: LIMITS.pages,
  previousReads: readings(LIMITS.previousReads),
  companionIds: ids(LIMITS.ids),
  excludedCompanionIds: ids(LIMITS.ids),
})

describe('accepts', () => {
  it('a book with only what it must have', () => expectAccepted('book', {}))
  it('a book with every field', async () => {
    expect(new Set(Object.keys(fullBook))).toEqual(new Set(Object.keys(bookSchema.shape)))
    await expectAccepted('book', fullBook)
  })
  it.each(['x', 'å', '€', '😀'])('the largest possible book, written with %s', (letter) =>
    expectAccepted('book', largestBook(letter)),
  )
  it.each(['x', 'å', '€', '😀'])('the largest possible dog-ear, written with %s', (letter) =>
    expectAccepted('dogEar', {
      characterName: letter.repeat(LIMITS.shortText / letter.length),
      text: letter.repeat(LIMITS.longText / letter.length),
      page: LIMITS.pages,
      isFavorite: true,
      addedAt: 1,
      legacy: letter.repeat(LIMITS.legacy / letter.length),
    }),
  )
  it('fields that are emptied', () =>
    expectAccepted('book', {
      ...{ author: '', authorGender: '', genre: '', started: '', finished: '', color: '', summary: '', legacy: '' },
      ...{ rating: 0, pages: 0, currentPage: 0, addedAt: 0, previousReads: [{}], companionIds: [] },
      size: { w: 0, h: 0, d: 0 },
    }))
  it('numbers that Firestore stores as decimals', () => expectAccepted('book', { rating: -0, pages: 12.5 }))
  it.each(choices)('every choice in %s: %s', async (kind, field, options) => {
    for (const option of options) {
      await expectAccepted(kind, {
        [field]: option,
        ...(field === 'genre' && option === 'other' && { customGenre: 'Krimi' }),
      })
    }
  })
  it('a half-known date', () => expectAccepted('book', { started: '2024', finished: '2024-05-06' }))
  it('ids that look like the reserved ones', () => expectAccepted('book', { companionIds: unusualIds }))
  it.each(unusualIds)('a dog-ear for the book %s', (bookId) => expectAccepted('dogEar', { bookId }))
  it.each(Object.values(LIMITS.goalYear))('a goal for the year %s', (year) =>
    expectAccepted('goals', { goalsByYear: { [year]: 1 } }),
  )
  it('the highest goal', () => expectAccepted('goals', { currentGoal: LIMITS.goal.max }))
  it('no goals at all', async () => {
    await expectAllowed(reader.doc('users/reader/settings/goals').set({}))
    await expectAccepted('goals', { goalsByYear: {} })
  })
  it('a goal for every possible year', () => {
    const { min, max } = LIMITS.goalYear
    const years = Array.from({ length: max - min + 1 }, (_, n) => [String(min + n), LIMITS.goal.max])
    return expectAccepted('goals', { currentGoal: LIMITS.goal.min, goalsByYear: Object.fromEntries(years) })
  })
  it('unknown parts of a copy, up to the limit', () =>
    expectAllowed(newcomer.doc('users/newcomer/settings/legacy').set({ legacy: text(LIMITS.legacy) })))
})

describe('refuses a book with', () => {
  it.each<[string, Changes]>([
    ['an unknown field', { mood: 'glad' }],
    ['an empty title', { title: '' }],
    ['an unknown status', { status: 'lost' }],
    ['an unknown gender', { authorGender: 'x' }],
    ['an unknown genre', { genre: 'Krimi' }],
    ['an unknown motif', { motif: 'cat' }],
    ['an own genre without the genre "other"', { genre: 'novel', customGenre: 'Krimi' }],
    ['an empty own genre without a genre', { customGenre: '' }],
    ['the genre "other" without its name', { genre: 'other' }],
    ['the genre "other" with an empty name', { genre: 'other', customGenre: '' }],
    ['a rating over the limit', { rating: LIMITS.rating + 1 }],
    ['half a star', { rating: 3.5 }],
    ['a negative rating', { rating: -1 }],
    ['too many pages', { pages: LIMITS.pages + 1 }],
    ['fewer pages than none', { pages: -1 }],
    ['a page after the last possible', { currentPage: LIMITS.pages + 1 }],
    ['pages that are not a number', { pages: NaN }],
    ['a date in another form', { started: '3. maj 2024' }],
    ['half a date', { finished: '2024-05' }],
    ['too many earlier readings', { previousReads: readings(LIMITS.previousReads + 1) }],
    ['too many companions', { companionIds: ids(LIMITS.ids + 1, 5) }],
    ['too many excluded companions', { excludedCompanionIds: ids(LIMITS.ids + 1, 5) }],
    ['a companion with a too long id', { companionIds: ['a', text(81)] }],
    ['two companions in one id', { companionIds: ['a,b'] }],
    ['a companion with a reserved id', { companionIds: ['a', '__b__'] }],
    ['an excluded companion with an empty id', { excludedCompanionIds: [''] }],
    ['an excluded companion called lists', { excludedCompanionIds: ['lists', 'a'] }],
    ['a color by name', { color: 'red' }],
    ['a picture over the limit', { coverPhoto: photoOf(LIMITS.photo + 1) }],
    ['a picture from somewhere else', { coverPhoto: 'https://example.com/a.jpg' }],
    ['a spine without a stripe', { spineColors: { text: '#ffffff' } }],
    ['a text on the spine with a color by name', { spineColors: { text: 'red', stripe: '#ffffff' } }],
    ['a stripe with a color by name', { spineColors: { text: '#ffffff', stripe: 'red' } }],
    ['an unknown part of the spine', { spineColors: { text: '#ffffff', stripe: '#ffffff', x: 1 } }],
    ['a size without a depth', { size: { w: 1, h: 1 } }],
    ['a negative width', { size: { w: -1, h: 1, d: 1 } }],
    ['a negative height', { size: { w: 1, h: -1, d: 1 } }],
    ['a negative depth', { size: { w: 1, h: 1, d: -1 } }],
    ['an endless size', { size: { w: 1, h: 1, d: Infinity } }],
    ['an unknown part of the size', { size: { w: 1, h: 1, d: 1, x: 1 } }],
    ['a time before 1970', { addedAt: -1 }],
    ['an endless time', { addedAt: Infinity }],
  ])('%s', (_, changes) => expectRefused('book', changes))

  it.each(Object.entries(TEXT_LIMITS.book))('one letter too much in %s', (field, limit) =>
    expectRefused('book', { genre: 'other', customGenre: 'Krimi', [field]: text(limit + 1) }),
  )
  it.each(Object.entries(TEXT_LIMITS.book))('emoji up to the limit and one letter in %s', (field, limit) =>
    expectRefused('book', { genre: 'other', customGenre: 'Krimi', [field]: tooManyWithEmoji(limit) }),
  )
})

describe('refuses a dog-ear with', () => {
  it.each<[string, Changes]>([
    ['an unknown field', { mood: 'glad' }],
    ['an unknown kind', { kind: 'citat' }],
    ['a book id that is too long', { bookId: text(81) }],
    ['a reserved book id', { bookId: '__book__' }],
    ['the book id lists', { bookId: 'lists' }],
    ['a book id with a slash', { bookId: 'a/b' }],
    ['a page after the last possible', { page: LIMITS.pages + 1 }],
    ['an endless time', { addedAt: Infinity }],
  ])('%s', (_, changes) => expectRefused('dogEar', changes))

  it.each(Object.entries(TEXT_LIMITS.dogEar))('one letter too much in %s', (field, limit) =>
    expectRefused('dogEar', { [field]: text(limit + 1) }),
  )
  it.each(Object.entries(TEXT_LIMITS.dogEar))('emoji up to the limit and one letter in %s', (field, limit) =>
    expectRefused('dogEar', { [field]: tooManyWithEmoji(limit) }),
  )
})

describe('the id', () => {
  it.each(['book', 'dogEar'] as const)('of a %s is the name of its document', async (kind) => {
    const { path, base } = kinds[kind]
    await expectDenied(newcomer.doc(`users/newcomer/${path}`).set({ ...base, id: 'another' }))
    await expectDenied(reader.doc(`users/reader/${path}`).update({ id: 'another' }))
  })
  it.each(['lists', 'a.b', text(81)])('cannot be %s', async (id) => {
    await expectDenied(newcomer.doc(`users/newcomer/books/${id}`).set({ ...book, id }))
    await expectDenied(newcomer.doc(`users/newcomer/dogEars/${id}`).set({ ...dogEar, id }))
  })
})

describe('refuses settings with', () => {
  it.each<[string, Changes]>([
    ['an unknown field', { theme: 'dark' }],
    ['a goal of nothing', { currentGoal: LIMITS.goal.min - 1 }],
    ['a goal over the limit', { currentGoal: LIMITS.goal.max + 1 }],
    ['half a book as the goal', { currentGoal: 1.5 }],
    ['a goal for a year before the first', { goalsByYear: { [String(LIMITS.goalYear.min - 1).padStart(4, '0')]: 1 } }],
    ['a goal for a year after the last', { goalsByYear: { [LIMITS.goalYear.max + 1]: 1 } }],
    ['two years in one', { goalsByYear: { '2025,2026': 1 } }],
    ['a goal for something else than a year', { goalsByYear: { 2025: 1, next: 1 } }],
  ])('%s', (_, changes) => expectRefused('goals', changes))

  it.each([
    ['too much', { legacy: text(LIMITS.legacy + 1) }],
    ['something else than text', { legacy: { theme: 'dark' } }],
    ['another field', { legacy: '{}', theme: 'dark' }],
    ['nothing', {}],
  ])('%s kept from a copy', async (_, data) => {
    await expectDenied(newcomer.doc('users/newcomer/settings/legacy').set(data))
  })
})

/** The fields come from the schemas, so a new one is tried here from its first day. */
const everyField = Object.entries(kinds).flatMap(([kind, { schema }]) =>
  Object.keys(schema.shape).map((field) => [kind as Kind, field] as const),
)

describe('looks at the type of every field', () => {
  it.each(everyField)('%s: %s', async (kind, field) => {
    const needed = field === 'customGenre' ? { genre: 'other' } : {}
    for (const wrong of [null, { odd: 'x' }, [], 'odd', -7, true]) {
      const { base, schema } = kinds[kind]
      if (schema.safeParse({ ...base, ...needed, [field]: wrong }).success) continue
      await expectRefused(kind, { ...needed, [field]: wrong })
    }
  })
})

describe('a change', () => {
  beforeEach(startOver)
  const stored = () => reader.doc('users/reader/books/book-1')

  it('is judged together with what is already there', async () => {
    await expectAllowed(stored().update({ genre: 'other', customGenre: 'Krimi' }))
    await expectAllowed(stored().update({ rating: 4 }))
    await expectDenied(stored().update({ genre: 'novel' }))
    await expectAllowed(stored().update({ genre: 'novel', customGenre: deleteField() }))
  })
  it.each(['id', 'title', 'status'])('cannot take %s away', async (field) => {
    await expectDenied(stored().update({ [field]: deleteField() }))
  })
})

describe('200 writes at once, as when a copy is read in', () => {
  beforeEach(startOver)
  const writeMany = (data: object) => {
    const batch = newcomer.batch()
    for (const id of ids(200, 10)) batch.set(newcomer.doc(`users/newcomer/books/${id}`), { ...data, id })
    return batch.commit()
  }

  it('takes ordinary books', () => expectAllowed(writeMany(book)))
  it('takes books with every field', () => expectAllowed(writeMany(fullBook)))
  it('takes books with long texts and full lists', () =>
    expectAllowed(
      writeMany({
        ...fullBook,
        ...{ summary: text(LIMITS.longText), previousReads: readings(LIMITS.previousReads) },
        companionIds: ids(LIMITS.ids, 10),
      }),
    ))
  it('refuses all of them when one is wrong', async () => {
    const batch = newcomer.batch()
    batch.set(newcomer.doc('users/newcomer/books/book-1'), book)
    batch.set(newcomer.doc('users/newcomer/books/book-2'), book)
    await expectDenied(batch.commit())
  })
})

describe('firestore.rules says the same as the schemas about', () => {
  const functionBody = (name: string) => rules.split(`function ${name}(`)[1]?.split(/^ {4}\}$/m)[0] ?? ''
  const words = (list = '') => new Set([...list.matchAll(/'([^']*)'/g)].map(([, word]) => word))

  it.each([
    ['isBook', bookSchema],
    ['isDogEar', dogEarSchema],
    ['isGoals', goalsSchema],
  ])('the fields in %s', (name, schema) => {
    const [, known] = /keys\(\)\.hasOnly\(\[([^\]]*)\]\)/.exec(functionBody(name)) ?? []
    expect(words(known)).toEqual(new Set(Object.keys(schema.shape)))
  })

  it.each(choices)('the choices in %s: %s', (_, field, options) => {
    const [, allowed] = new RegExp(`\\b${field}\\b(?:', '\\w*'\\))?\\.matches\\('([^']*)'\\)`).exec(rules) ?? []
    expect(new Set(allowed?.split('|'))).toEqual(new Set<string>(options))
  })
})
