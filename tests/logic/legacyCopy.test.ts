import { describe, expect, it } from 'vitest'
import { copyFormatValues as values } from '../../src/data/copyFormatValues'
import { NotACopyError, readCopy, writeCopy } from '../../src/logic/legacyCopy'
import { bookFormat, translateRecord, writeBook } from '../../src/logic/legacyFields'
import { bookSchema } from '../../src/logic/schemas'
import type { Book, DogEar, UserLibrary } from '../../src/logic/types'
import sampleHtml from '../fixtures/copy/sample.html?raw'
import sampleJson from '../fixtures/copy/sample.json?raw'

type Fields = Record<string, unknown>
interface OldCopy extends Fields {
  books: Fields[]
  ears: Fields[]
  goals: Fields
}

const TODAY = '2026-12-30'
const MARK = values.mark

const parse = (text: string) => JSON.parse(text) as OldCopy
const copyOf = (parts: Fields) => JSON.stringify({ [MARK]: 1, gemt: '2026-12-29', books: [], ears: [], ...parts })
const read = (parts: Fields) => readCopy(copyOf(parts), values)
const write = (library: UserLibrary) => writeCopy(library, TODAY, values)
const roundTrip = (parts: Fields) => parse(write(read(parts).library).json)

const sample = readCopy(sampleJson, values)
const book = (id: string) => sample.library.books.find((candidate) => candidate.id === id)
const plain = { id: 'b1', title: 'Fyret', status: 'read' }

/** Objects as sorted lists, so that a field called __proto__ is compared like any other. */
function comparable(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(comparable)
  if (typeof value !== 'object' || value === null) return value
  return Object.entries(value)
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([name, content]) => [name, comparable(content)])
}

describe('the sample copy', () => {
  it('round-trips every accepted record', () => {
    const old = parse(sampleJson)
    const without = (records: Fields[], ids: string[]) => records.filter(({ id }) => !ids.includes(String(id)))
    const numbers: Record<string, Fields> = { b2: { rating: 4, pages: 96 }, b4: { page: 120 }, e2: { page: 7 } }
    const asNumbers = (record: Fields) => ({ ...record, ...numbers[String(record.id)] })
    const expected = {
      ...old,
      gemt: TODAY,
      books: without(old.books, ['lists', 'b14', 'b15', 'b16']).map(asNumbers),
      ears: without(old.ears, ['e5', 'e6', 'e7', 'e8']).map(asNumbers),
      goals: { 2025: 24, 2026: 30 },
    }
    expect(expected.books).toHaveLength(12)
    expect(parse(write(sample.library).json)).toStrictEqual(expected)
  })

  it('reads the same library from html and json', () => {
    expect(sample.savedOn).toBe('2026-12-29')
    expect(readCopy(sampleHtml, values)).toStrictEqual(sample)
    const { json, html } = write(sample.library)
    expect(readCopy(html, values)).toStrictEqual(readCopy(json, values))
    expect(readCopy(html, values)).toStrictEqual({
      library: sample.library,
      savedOn: TODAY,
      rejected: [],
      setAside: sample.setAside,
    })
  })

  it('translates every name', () => {
    expect(book('b1')).toStrictEqual({
      id: 'b1',
      title: 'Haven om natten',
      author: 'Ida Lund',
      status: 'read',
      rating: 5,
      pages: 312,
      genre: 'novel',
      authorGender: 'woman',
      motif: 'sun',
      color: '#1f5c57',
      started: '2026-03-01',
      finished: '2026-03-19',
      isFavorite: true,
      isAudiobook: false,
      isBookClub: false,
      country: 'Danmark',
      currentPage: 0,
      summary: 'En have, der kun blomstrer om natten.',
      review:
        String.raw`Smuk & stille.` +
        '\n' +
        String.raw`Jeg læste <script>alert("hej")</script> og &amp; og \u003c på side 3.`,
      companionIds: ['b2', 'b3'],
      excludedCompanionIds: ['b4'],
      addedAt: 1_772_323_200_000,
      previousReads: [
        { started: '2019-06-01', finished: '2019' },
        { started: '', finished: '2022-08-14' },
      ],
      readBefore: true,
      coverImage: 'forsider/haven-om-natten.jpg',
      showDrawnCover: false,
      spineColors: { text: '#FDF3E4', stripe: '#f0c987' },
      size: { w: 135, h: 210, d: 22 },
      blurb: 'Bagsidens tekst med “citationstegn”.',
      publisher: 'Forlaget Prøve',
      published: '2018',
      isbn: '9780000000002',
      companionNotes: 'Fyret og Åen & øen',
      legacy: '{"mood":{"lys":3,"ord":["grøn",null]}}',
    })
    expect(book('b2')).toMatchObject({ isBookClub: true, isAudiobook: false })
    expect(book('b3')).toMatchObject({ isBookClub: false, isAudiobook: true })
    expect(book('b12')).toStrictEqual({ id: 'b12', title: 'Kun en titel', status: 'want' })
    expect(sample.library.dogEars[0]).toStrictEqual({
      id: 'e1',
      bookId: 'b1',
      kind: 'quote',
      characterName: 'Alma',
      text: 'Natten er også en slags dag.',
      page: 12,
      isFavorite: true,
      addedAt: 1_772_323_200_001,
      legacy: '{"mood":"glad"}',
    })
    expect(sample.library.dogEars.map(({ kind }) => kind)).toStrictEqual(['quote', 'note', 'character', 'quote'])
    expect(sample.library.goals).toStrictEqual({ currentGoal: 30, goalsByYear: { 2025: 24, 2026: 30 } })
    expect(sample.library.extra).toBe('{"appearance":{"theme":"dark","sizes":[1,2]}}')
  })

  it('translates every fixed value', () => {
    const fixed = sample.library.books.map(({ id, genre, authorGender, motif }) => [id, genre, authorGender, motif])
    expect(fixed).toStrictEqual([
      ['b1', 'novel', 'woman', 'sun'],
      ['b2', 'shortStory', 'man', 'rainbow'],
      ['b3', 'shortStoryCollection', 'both', 'waves'],
      ['b4', 'graphicNovel', '', 'mountains'],
      ['b5', 'nonfiction', 'woman', 'dots'],
      ['b6', 'essays', 'woman', 'sprout'],
      ['b7', 'other', 'man', 'door'],
      ['b8', 'memoir', 'woman', 'moon'],
      ['b9', 'drama', 'man', 'house'],
      ['b10', 'childrensBook', 'both', 'none'],
      ['b11', '', undefined, 'auto'],
      ['b12', undefined, undefined, undefined],
    ])
    const withLegacy = sample.library.books.filter(({ legacy }) => legacy !== undefined)
    expect(withLegacy.map(({ id }) => id)).toStrictEqual(['b1', 'b11'])
  })

  it('tells which known fields it set aside, but not about unknown ones', () => {
    const fields = 'author rating pages authorGender color started finished isFavorite size previousReads'
    expect(sample.setAside).toStrictEqual(
      fields.split(' ').map((field) => ({ id: 'b11', title: 'Den skæve bog', field })),
    )
  })

  it('keeps an unknown genre as customGenre', () => {
    expect(book('b7')).toMatchObject({ genre: 'other', customGenre: 'Krimi' })
  })

  it('reports each rejected record with its reason', () => {
    expect(sample.rejected).toStrictEqual([
      { kind: 'book', id: 'lists', title: 'Navnet er optaget', reason: 'invalid-id' },
      { kind: 'book', id: 'b14', title: '', reason: 'missing-title' },
      { kind: 'book', id: 'b15', title: 'Sat på pause', reason: 'unknown-status' },
      { kind: 'book', id: 'b16', title: 'Alt for lang forfatter', reason: 'too-large', field: 'author' },
      { kind: 'dogEar', id: 'e5', title: 'Bogen findes ikke.', reason: 'missing-book' },
      { kind: 'dogEar', id: 'e6', title: '', reason: 'empty' },
      { kind: 'dogEar', id: 'e7', title: 'Bogen kom ikke med.', reason: 'missing-book' },
      { kind: 'dogEar', id: 'e8', title: 'En ukendt slags.', reason: 'unknown-kind' },
      { kind: 'goal', id: '2024', title: '', reason: 'empty' },
    ])
  })
})

describe('the html copy', () => {
  it('escapes </script> and user text in the html copy', () => {
    const { html } = write(sample.library)
    expect(html.match(/<script/g)).toHaveLength(1)
    expect(html.match(/<\/script/g)).toHaveLength(1)
    expect(html).toContain('&lt;script&gt;alert(&quot;hej&quot;)&lt;/script&gt;')
    expect(html).toContain('<h2>Åen &amp; øen</h2>')
    expect(html).toContain('Husk &lt;b&gt;haven&lt;/b&gt; &amp; månen.')
  })

  it('lets no text the page shows become a tag', () => {
    const page = (text: string) => {
      const book: Book = { ...plain, status: 'read', title: text, author: text, summary: text, review: text }
      const dogEars = (['quote', 'note', 'character'] as const).map((kind): DogEar => ({
        id: kind,
        bookId: book.id,
        kind,
        text,
        characterName: text,
      }))
      return write({ books: [book], dogEars, goals: null, extra: null }).html
    }
    const tags = (html: string) => html.match(/<[^>]*>?/g)
    const evil = `</ScRiPt><img src=x onerror="alert('1')">&amp;`
    const html = page(evil)
    expect(tags(html)).toStrictEqual(tags(page('harmless')))
    // The title, the author, two texts, and the text and name of the dog-ears. A note does not show its name.
    expect(html.split('&lt;/ScRiPt&gt;&lt;img src=x onerror=&quot;alert(&#39;1&#39;)&quot;&gt;&amp;amp;')).toHaveLength(
      10,
    )
  })

  it('shows the books with their readings, texts and dog-ears', () => {
    const { html } = write(sample.library)
    expect(html).toContain('Gemt fra Læsel 30. dec 2026 · 12 bøger · 2 citater · 1 noter · 1 personnoter')
    expect(html).toContain(
      '<p class="m">Ida Lund · Genlæst 2019 · Genlæst 14. aug 2022 · Genlæst 19. mar 2026 · 312 sider · ★★★★★ · ♥</p>',
    )
    expect(html).toContain('<li>“Natten er også en slags dag.” – Alma ♥ <small>Side 12</small></li>')
  })

  it('shows those being read first, then the latest, then by title, and dog-ears by page', () => {
    const books: Book[] = [
      { id: 'b1', title: 'Ø uden dato', status: 'want' },
      { id: 'b2', title: 'Ældst', status: 'read', finished: '2024' },
      { id: 'b3', title: 'A uden dato', status: 'want' },
      { id: 'b4', title: 'Nyest', status: 'read', started: '2020-01-01', finished: '2026-05-05' },
      { id: 'b5', title: 'Læses', status: 'reading', started: '2019-01-01' },
      { id: 'b6', title: 'Å uden dato', status: 'want' },
    ]
    const dogEars = [undefined, 120, 0, 7].map((page, index): DogEar => ({
      id: `e${index}`,
      bookId: 'b5',
      kind: 'note',
      text: `n${index}`,
      ...(page !== undefined && { page }),
    }))
    const { html } = write({ books, dogEars, goals: null, extra: null })
    const shown = [...html.matchAll(/<(?:h2|li)>([^<]*)/g)].map(([, text]) => text)
    expect(shown).toStrictEqual([
      ...['Læses', 'n3 ', 'n1 ', 'n0', 'n2'],
      ...['Nyest', 'Ældst', 'A uden dato', 'Ø uden dato', 'Å uden dato'],
    ])
  })

  it('finds the data however the tag is written', () => {
    const data = copyOf({ books: [plain] })
    const page = `<html><SCRIPT id=${MARK} type='application/json'>\n${data}\n</SCRIPT ></html>`
    expect(readCopy(page, values).library.books).toStrictEqual([plain])
  })
})

describe('a file that is not a copy', () => {
  it.each([
    ['an empty file', ''],
    ['other html', '<!DOCTYPE html><html><body><script>let a = 1</script></body></html>'],
    ['html that only mentions the mark', `<p>id="${MARK}"</p>`],
    ['html with broken data', `<script id="${MARK}">{"books":</script>`],
    ['other json', '{"books":[],"ears":[]}'],
    ['another version of the format', copyOf({ [MARK]: 2 })],
    ['a copy without dog-ears', copyOf({ ears: undefined })],
    ['json cut off halfway', copyOf({ books: [plain] }).slice(0, -5)],
    ['a page full of unfinished tags', '<script '.repeat(100_000)],
    ['json that is not an object', `<script id="${MARK}">null</script>`],
  ])('throws NotACopyError for %s', (_name, text) => {
    expect(() => readCopy(text, values)).toThrow(NotACopyError)
  })
})

describe('data that must not be lost', () => {
  it('keeps values it cannot use, and lets a value the user has chosen since win over them', () => {
    const odd = { ...plain, gender: 'Ukendt', pages: '312 s.', rating: -1, published: 2019 }
    const { books, ...rest } = read({ books: [odd] }).library
    expect(books[0]).toStrictEqual({ ...plain, legacy: expect.any(String) as string })
    expect(parse(write({ books, ...rest }).json).books).toStrictEqual([odd])

    const edited = books.map((old) => ({ ...old, authorGender: 'man' as const, pages: 312 }))
    expect(parse(write({ books: edited, ...rest }).json).books).toStrictEqual([{ ...odd, gender: 'Mand', pages: 312 }])
  })

  it('keeps the good entries of a list in view, and the bad ones through an edit', () => {
    const wrongDate = { s: '2020-01-01', f: '20222-08-14' }
    const old = { ...plain, foer: [{ f: '2019' }, wrongDate], mates: ['b2', 'x y', 'b3'], ejMates: [null, 'b4', 7] }
    const { library, setAside, rejected } = read({ books: [old] })
    expect(library.books[0]).toMatchObject({
      previousReads: [{ finished: '2019' }],
      companionIds: ['b2', 'b3'],
      excludedCompanionIds: ['b4'],
    })
    expect(rejected).toStrictEqual([])
    const fields = ['previousReads', 'companionIds', 'excludedCompanionIds', 'excludedCompanionIds']
    expect(setAside).toStrictEqual(fields.map((field) => ({ id: 'b1', title: 'Fyret', field })))

    const edited = library.books.map((book) => ({
      ...book,
      previousReads: [...(book.previousReads ?? []), { started: '', finished: '2026' }],
      companionIds: ['b9'],
      excludedCompanionIds: [],
    }))
    expect(parse(write({ ...library, books: edited }).json).books).toStrictEqual([
      { ...old, foer: [{ f: '2019' }, { s: '', f: '2026' }, wrongDate], mates: ['b9', 'x y'], ejMates: [null, 7] },
    ])
  })

  it('keeps what it does not know inside a size or the colours of a spine through an edit', () => {
    const old = { ...plain, size: { w: 1, h: 2, d: 3, unit: 'mm' }, ryg: { ink: '#000000', m: '#ffffff', x: 1 } }
    const { library, setAside } = read({ books: [old] })
    expect(library.books[0]).toMatchObject({
      size: { w: 1, h: 2, d: 3 },
      spineColors: { text: '#000000', stripe: '#ffffff' },
    })
    expect(setAside).toStrictEqual([])
    const books = library.books.map((book) => ({ ...book, size: { w: 4, h: 5, d: 6 } }))
    expect(parse(write({ ...library, books }).json).books).toStrictEqual([
      { ...old, size: { w: 4, h: 5, d: 6, unit: 'mm' } },
    ])
  })

  it('reads a title or a text that is a number as text', () => {
    const { library, rejected, setAside } = read({
      books: [{ ...plain, title: 1984 }],
      ears: [
        { id: 'e1', book: 'b1', kind: 'note', text: 0 },
        { id: 'e2', book: 'b1', kind: 'person', who: 101 },
      ],
    })
    expect(library.books[0]?.title).toBe('1984')
    expect(library.dogEars).toMatchObject([{ text: '0' }, { characterName: '101' }])
    expect([...rejected, ...setAside]).toStrictEqual([])
  })

  it('does not cut a sign in half when it shortens a title in a report', () => {
    const family = '👩‍👩‍👧'
    const { rejected } = read({ books: [{ ...plain, title: `${'x'.repeat(97)}${family}y`, status: '' }] })
    expect(rejected).toMatchObject([{ title: 'x'.repeat(97) }])
  })

  it('has customGenre exactly when the genre is other', () => {
    const isValid = (fields: Fields) => bookSchema.safeParse({ ...plain, ...fields }).success
    expect(isValid({ genre: 'other', customGenre: 'Krimi' })).toBe(true)
    expect(isValid({ genre: 'other' })).toBe(false)
    expect(isValid({ genre: 'other', customGenre: '' })).toBe(false)
    expect(isValid({ genre: 'novel', customGenre: 'Krimi' })).toBe(false)
    expect(isValid({ customGenre: 'Krimi' })).toBe(false)
  })

  it('does not write fields that are undefined, nor lose legacy text it cannot read', () => {
    const books = [{ id: 'b1', title: 'Fyret', status: 'read' as const, author: undefined, legacy: 'broken' }]
    const { json } = write({ books, dogEars: [], goals: null, extra: null })
    expect(parse(json)).toStrictEqual({
      [MARK]: 1,
      gemt: TODAY,
      books: [{ ...plain, legacy: 'broken' }],
      ears: [],
    })
  })

  it('reports every goal it cannot use, and why', () => {
    const invalid = (id: string) => ({ kind: 'goal', id, title: '', reason: 'invalid-value' })
    const empty = (id: string) => ({ kind: 'goal', id, title: '', reason: 'empty' })
    const years = { 1000: 1, 9999: 10_000, 2026: '30' }
    const unusable = { soon: 5, '0999': 5, 2021: 0, 2022: 10_001, 2023: 2.5, 2024: -1, 2025: 'mange' }
    const { library, rejected } = read({ goal: '12', goals: { ...years, ...unusable } })
    expect(library.goals).toStrictEqual({ currentGoal: 12, goalsByYear: { 1000: 1, 2026: 30, 9999: 10_000 } })
    expect(rejected).toHaveLength(7)
    expect(rejected).toEqual(
      expect.arrayContaining([empty('2021'), ...['soon', '0999', '2022', '2023', '2024', '2025'].map(invalid)]),
    )

    const wrong = read({ goal: 'mange', goals: [1] })
    expect(wrong.library).toMatchObject({ goals: null, extra: null })
    expect(wrong.rejected).toStrictEqual([invalid('goal'), invalid('goals')])
    expect(read({ goal: 0, goals: null }).rejected).toStrictEqual([empty('goal'), empty('goals')])
    expect(read({ goal: 10_001 }).rejected).toStrictEqual([invalid('goal')])
    expect(read({}).rejected).toStrictEqual([])

    // JSON can hold a number so large that it becomes Infinity.
    const endless = readCopy(copyOf({ goals: { 2027: 1 } }).replace('"2027":1', '"2027":1e999'), values)
    expect(endless.rejected).toStrictEqual([invalid('2027')])
  })

  it('accepts dog-ears for books that are already on the shelf', () => {
    const ears = ['b1', 'b2', 'b3'].map((book, index) => ({ id: `e${index}`, book, kind: 'note', text: 'Ny' }))
    const text = copyOf({ books: [plain, { ...plain, id: 'b2', status: 'paused' }], ears })
    const { library, rejected } = readCopy(text, values, { knownBookIds: new Set(['b2']) })
    expect(library.dogEars.map(({ bookId }) => bookId)).toStrictEqual(['b1', 'b2'])
    expect(rejected).toMatchObject([
      { id: 'b2', reason: 'unknown-status' },
      { id: 'e2', reason: 'missing-book' },
    ])
    expect(readCopy(text, values).library.dogEars).toHaveLength(1)
  })

  it('accepts a record at each limit and rejects it one over, without shortening', () => {
    const text = (length: number) => 'x'.repeat(length)
    const ids = (length: number) => Array.from({ length }, (_, index) => `b${index}`)
    const reads = (length: number) => Array.from({ length }, () => ({ s: '', f: '2020' }))
    const legacyOf = (length: number) => text(length - '{"extra":""}'.length)
    const fits: Fields[] = [
      { title: text(500), author: text(500), country: text(500), publisher: text(500), genre: text(500) },
      { note: text(20_000), review: text(20_000), blurb: text(20_000), fellows: text(20_000) },
      { mates: ids(500), ejMates: ids(500), foer: reads(100), rating: 5, pages: 100_000, page: 100_000 },
      { extra: legacyOf(50_000) },
    ]
    const books = fits.map((fields, index) => ({ ...plain, id: `b${index}`, ...fields }))
    expect(roundTrip({ books }).books).toStrictEqual(books)

    const tooLarge: Fields[] = [
      ...['title', 'author', 'country', 'publisher', 'genre'].map((name) => ({ [name]: text(501) })),
      ...['note', 'review', 'blurb', 'fellows'].map((name) => ({ [name]: text(20_001) })),
      { mates: ids(501) },
      { foer: reads(101) },
      { rating: 6 },
      { pages: 100_001 },
      { extra: legacyOf(50_001) },
    ]
    const over = read({ books: tooLarge.map((fields, index) => ({ ...plain, id: `b${index}`, ...fields })) })
    expect(over.library.books).toStrictEqual([])
    expect(over.rejected.every(({ reason }) => reason === 'too-large')).toBe(true)
    expect(over.rejected.map(({ field }) => field)).toStrictEqual([
      ...['title', 'author', 'country', 'publisher', 'genre', 'summary', 'review', 'blurb', 'companionNotes'],
      ...['companionIds', 'previousReads', 'rating', 'pages', 'legacy'],
    ])

    const ear = { id: 'e1', book: 'b1', kind: 'note', text: text(20_001) }
    expect(read({ books: [plain], ears: [ear] }).rejected).toMatchObject([
      { kind: 'dogEar', reason: 'too-large', field: 'text' },
    ])
    expect(read({ other: text(50_000) })).toMatchObject({
      library: { extra: null },
      rejected: [{ kind: 'extra', id: '', title: '', reason: 'too-large' }],
    })
  })

  it('counts an emoji as two letters, as the database does', () => {
    const smileys = (length: number) => '😀'.repeat(length / 2)
    const limits = { title: 500, author: 500, country: 500, publisher: 500, published: 500, isbn: 500, img: 500 }
    const longLimits = { genre: 500, note: 20_000, review: 20_000, blurb: 20_000, fellows: 20_000 }
    const fields = Object.entries({ ...limits, ...longLimits })
    const booksWith = (extra: string) =>
      fields.map(([name, limit]) => ({ ...plain, id: name, [name]: smileys(limit) + extra }))
    expect(roundTrip({ books: booksWith('') }).books).toStrictEqual(booksWith(''))

    const unknownField = { ...plain, id: 'extra', extra: smileys(50_000) }
    const over = read({ books: [...booksWith('x'), unknownField] })
    expect(over.library.books).toStrictEqual([])
    expect(over.rejected.map(({ id, reason, field }) => [id, reason, field])).toStrictEqual([
      ...['title', 'author', 'country', 'publisher', 'published', 'isbn'].map((name) => [name, 'too-large', name]),
      ['img', 'too-large', 'coverImage'],
      ['genre', 'too-large', 'genre'],
      ['note', 'too-large', 'summary'],
      ...['review', 'blurb'].map((name) => [name, 'too-large', name]),
      ['fellows', 'too-large', 'companionNotes'],
      ['extra', 'too-large', 'legacy'],
    ])

    const ears = [
      { id: 'e1', book: 'b1', kind: 'note', text: `${smileys(20_000)}x` },
      { id: 'e2', book: 'b1', kind: 'person', who: `${smileys(500)}x` },
    ]
    expect(read({ books: [plain], ears, other: smileys(50_000) }).rejected).toMatchObject([
      { id: 'e1', reason: 'too-large', field: 'text' },
      { id: 'e2', reason: 'too-large', field: 'characterName' },
      { kind: 'extra', reason: 'too-large' },
    ])
  })

  it('reports records without a usable id, also those that are not records at all', () => {
    const ids = ['', 'a b', 'bøg', '__name__', 'x'.repeat(81), 'lists', undefined, 7]
    const books = [...ids.map((id) => ({ ...plain, id })), null, 'text', []]
    const { library, rejected } = read({ books, ears: [null] })
    expect(library.books).toStrictEqual([])
    expect(rejected).toHaveLength(books.length + 1)
    expect(rejected.every(({ reason }) => reason === 'invalid-id')).toBe(true)
  })

  it('keeps the last of several records with the same id, as the old app does, and reports the others', () => {
    const ear = { id: 'e1', book: 'b1', kind: 'note', text: 'Ny' }
    const { library, rejected } = read({
      books: [{ ...plain, title: 'Gammel' }, plain, plain],
      ears: [{ ...ear, text: 'Gammel note' }, ear],
    })
    expect(library.books).toStrictEqual([plain])
    expect(library.dogEars).toMatchObject([{ text: 'Ny' }])
    expect(rejected).toStrictEqual([
      { kind: 'book', id: 'b1', title: 'Gammel', reason: 'duplicate-id' },
      { kind: 'dogEar', id: 'e1', title: 'Gammel note', reason: 'duplicate-id' },
    ])
  })
})

describe('a file made to do harm', () => {
  it('lets no field name change other objects, and keeps the field', () => {
    const evil = '{"polluted":true}'
    const text = copyOf({ books: [{ ...plain, AAA: 1 }], AAA: 1, goals: { AAA: 1 } })
    const { library, rejected } = readCopy(text.replaceAll('"AAA":1', `"__proto__":${evil}`), values)
    expect(({} as Fields).polluted).toBeUndefined()
    expect(Object.getPrototypeOf(library.books[0])).toBe(Object.prototype)
    expect(library.books[0]?.legacy).toBe(`{"__proto__":${evil}}`)
    expect(library.extra).toBe(`{"__proto__":${evil}}`)
    expect(rejected).toStrictEqual([{ kind: 'goal', id: '__proto__', title: '', reason: 'invalid-value' }])
    const { json } = write(library)
    expect(json.split(`"__proto__":${evil}`)).toHaveLength(3)
    expect(({} as Fields).polluted).toBeUndefined()
  })

  it('does not take names that every object has for known values', () => {
    const odd = { ...plain, genre: 'constructor', motif: 'toString', gender: 'valueOf', hasOwnProperty: 1 }
    const { books } = read({ books: [odd] }).library
    expect(books[0]).toMatchObject({ genre: 'other', customGenre: 'constructor' })
    expect(roundTrip({ books: [odd] }).books).toStrictEqual([odd])
    const ear = { id: 'e1', book: 'b1', kind: 'constructor', text: 'x' }
    expect(read({ books: [plain], ears: [ear] }).rejected).toMatchObject([{ reason: 'unknown-kind' }])
  })
})

const isRecordWith = (value: unknown, name: string) => typeof value === 'object' && value !== null && name in value

/** The same "random" numbers every time, so a failure can be repeated. */
function createRandom(seed: number) {
  let state = seed
  return (below: number) => {
    state = (state * 48_271) % 2_147_483_647
    return state % below
  }
}

describe('many made-up libraries', () => {
  const random = createRandom(2026)
  const pick = <Item>(options: readonly Item[]) => options[random(options.length)] as Item
  const texts = ['', ' ', 'Æ', '</script><!--', '&amp; &lt;', String.raw`\u003c \" \\`, '\n\t\r\u2028', '📚', '"']
  const oddities: unknown[] = [null, true, false, [], {}, [[]], { s: 1 }, { toString: 'x' }]
  const numbers = [0, -3, 1.5]
  const reads = [{}, { s: '', f: '2020' }, { s: '2020' }, { f: '20222-08-14' }, { s: 1 }, { f: '2021', x: 1 }, null]
  const ids = ['b1', 'b_2', 'x y', '', null, 7]
  const some = (options: unknown[]) => Array.from({ length: random(5) }, () => pick(options))
  const sizes = [
    { w: 1, h: 2.5, d: 3 },
    { w: 1, h: 2, d: 3, unit: 'mm' },
    { w: 1, h: 2 },
  ]
  const usual = new Map<string, () => unknown>([
    ['genre', () => pick([...Object.values(values.genres), 'Krimi'])],
    ['gender', () => pick(Object.values(values.authorGenders))],
    ['motif', () => pick(Object.values(values.motifs))],
    ['started', () => pick(['', '2024', '2024-02-29', '2024-02'])],
    ['finished', () => pick(['', '2025', '2025-01-01', '12025-01-01'])],
    ['foer', () => some(reads)],
    ['mates', () => some(ids)],
    ['ejMates', () => some(ids)],
    ['size', () => pick(sizes)],
    ['ryg', () => pick([{ ink: '#000000', m: '#ABCDEF' }, { ink: '#000000', m: '#ABCDEF', x: 1 }, { ink: 'red' }])],
    ['color', () => pick(['', '#aBc123', 'red'])],
    // Text with a number in these becomes a number on purpose, which the sample covers.
    ['rating', () => pick([0, 1, 5, 2.5, -1, 'ca. 3'])],
    ['pages', () => pick([0, 312, 2.5, -1, 'ca. 300'])],
    ['page', () => pick([0, 40, 2.5, -1, 'side 3'])],
    // A number here becomes text on purpose, which has its own test.
    ['who', () => pick(texts)],
  ])
  const createValue = (name: string) => {
    // In a number, null means 0, as in the old app.
    if (random(4) === 0) return pick(oddities) ?? (['rating', 'pages', 'page'].includes(name) ? false : null)
    return usual.get(name)?.() ?? pick([...texts, ...numbers])
  }
  const createRecord = (names: string[], fixed: Fields): Fields => {
    const chosen = [...names, 'constructor', 'legacy', 'new field'].filter(() => random(3) > 0)
    const entries = chosen.map((name): [string, unknown] => [name, createValue(name)])
    if (random(4) === 0) entries.push(['__proto__', { polluted: pick(texts) }])
    return Object.fromEntries([...entries, ...Object.entries(fixed)])
  }
  const createCopy = () => ({
    [MARK]: 1,
    gemt: TODAY,
    books: Array.from({ length: 5 }, (_, index) =>
      createRecord(Object.values(values.bookFields), {
        id: `b${index}`,
        title: `${pick(texts)}.`,
        status: pick(['want', 'reading', 'read']),
      }),
    ),
    ears: Array.from({ length: 5 }, (_, index) =>
      createRecord(Object.values(values.dogEarFields), {
        id: `e${index}`,
        book: `b${random(5)}`,
        kind: pick(Object.values(values.dogEarKinds)),
        text: `${pick(texts)}.`,
      }),
    ),
    goal: 1 + random(50),
    goals: { 2026: 1 + random(50) },
    more: pick(oddities),
  })

  const LISTS = ['foer', 'mates', 'ejMates']
  /** As text, since bad entries of a list are written after the good ones. */
  const entriesOf = (value: unknown) =>
    Array.isArray(value)
      ? value.map((entry) => JSON.stringify(comparable(entry))).sort((a, b) => (a < b ? -1 : 1))
      : value
  const inAnyOrder = (record: Fields) =>
    comparable(
      Object.fromEntries(
        Object.entries(record).map(([name, value]) => [name, LISTS.includes(name) ? entriesOf(value) : value]),
      ),
    )
  const without = (record: Fields | undefined, names: string[]) =>
    inAnyOrder(Object.fromEntries(Object.entries(record ?? {}).filter(([name]) => !names.includes(name))))

  it('come back without a single change', () => {
    for (let round = 0; round < 40; round += 1) {
      const old = createCopy()
      const { library, rejected } = readCopy(JSON.stringify(old), values)
      expect(rejected).toStrictEqual([])
      const { json, html } = write(library)
      const written = parse(json)
      expect(written.books.map(inAnyOrder)).toStrictEqual(old.books.map(inAnyOrder))
      expect(written.ears.map(inAnyOrder)).toStrictEqual(old.ears.map(inAnyOrder))
      expect(without(written, ['books', 'ears'])).toStrictEqual(without(old, ['books', 'ears']))
      expect(readCopy(html, values).library).toStrictEqual(library)
    }
  })

  it('lose nothing but what an ordinary edit changes', () => {
    const newRead = { started: '', finished: '2026-12-24' }
    const edit = ({ review: _cleared, ...book }: Book): Book => ({
      ...book,
      finished: '2026-12-24',
      companionIds: [...(book.companionIds ?? []), 'new-id'],
      previousReads: [...(book.previousReads ?? []), newRead],
      size: { w: 9, h: 9, d: 9 },
    })
    const touched = ['review', 'finished', 'mates', 'foer', 'size']
    for (let round = 0; round < 40; round += 1) {
      const old = createCopy()
      const { library, setAside } = readCopy(JSON.stringify(old), values)
      const written = parse(write({ ...library, books: library.books.map(edit) }).json)
      const isSetAside = (id: unknown, field: string) =>
        setAside.some((entry) => entry.id === id && entry.field === field)

      expect(written.ears.map(inAnyOrder)).toStrictEqual(old.ears.map(inAnyOrder))
      for (const [index, before] of old.books.entries()) {
        const after = written.books[index]
        expect(without(after, touched)).toStrictEqual(without(before, touched))
        // She replaced one date. If the old one could not be used, she was told.
        expect(after?.finished).toBe('2026-12-24')
        const couldBeUsed = ['', '2025', '2025-01-01', undefined].includes(before.finished as string | undefined)
        expect(isSetAside('b' + String(index), 'finished')).toBe(!couldBeUsed)
        // A list that was not a list at all is replaced, and she was told. Otherwise every entry is still there.
        const mates = Array.isArray(before.mates) ? (before.mates as unknown[]) : []
        const foer = Array.isArray(before.foer) ? (before.foer as unknown[]) : []
        expect(entriesOf(after?.mates)).toStrictEqual(entriesOf([...mates, 'new-id']))
        expect(entriesOf(after?.foer)).toStrictEqual(entriesOf([...foer, { s: '', f: '2026-12-24' }]))
        expect(isSetAside(before.id, 'companionIds')).toBe(
          before.mates !== undefined &&
            (!Array.isArray(before.mates) || mates.some((id) => id !== 'b1' && id !== 'b_2')),
        )
        if (isRecordWith(before.size, 'unit')) expect(after?.size).toMatchObject({ unit: 'mm' })
      }
    }
  })
})

describe('a book from the library', () => {
  const format = bookFormat(values)
  const read = (source: string) => translateRecord({ id: 'b', title: 'Haven', source }, format).fields

  it('has the box ticked, and is written as it was', () => {
    expect(read('Bib')).toStrictEqual({ id: 'b', title: 'Haven', isLibraryBook: true })
    const book = { id: 'b', title: 'Haven', status: 'read', isLibraryBook: true } as const
    expect(writeBook(book, values).source).toBe('Bib')
  })

  it('does not get the box back from a note left by an earlier version', () => {
    const legacy = '{"source":"Bib"}'
    const book = { id: 'b', title: 'Haven', status: 'read', isLibraryBook: false, legacy } as const
    expect(writeBook(book, values).source).toBe('')
  })

  it('keeps another note in the same field, and writes it again', () => {
    expect(read('Reol')).toStrictEqual({ id: 'b', title: 'Haven', legacy: '{"source":"Reol"}' })
    const book = { id: 'b', title: 'Haven', status: 'read', isLibraryBook: false, legacy: '{"source":"Reol"}' } as const
    expect(writeBook(book, values).source).toBe('Reol')
  })
})
