import { describe, expect, it } from 'vitest'
import { copyFormatValues as values } from '../../src/data/copyFormatValues'
import { NotACopyError, readCopy, writeCopy } from '../../src/logic/legacyCopy'
import type { UserLibrary } from '../../src/logic/types'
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
    expect(readCopy(html, values)).toStrictEqual({ library: sample.library, savedOn: TODAY, rejected: [] })
  })

  it('translates names and values', () => {
    expect(book('b1')).toMatchObject({
      authorGender: 'woman',
      genre: 'novel',
      motif: 'sun',
      previousReads: [
        { started: '2019-06-01', finished: '2019' },
        { started: '', finished: '2022-08-14' },
      ],
      readBefore: true,
      showDrawnCover: false,
      spineColors: { text: '#FDF3E4', stripe: '#f0c987' },
      companionNotes: 'Fyret og Åen & øen',
      companionIds: ['b2', 'b3'],
      excludedCompanionIds: ['b4'],
      legacy: '{"mood":{"lys":3,"ord":["grøn",null]}}',
    })
    expect(book('b12')).toStrictEqual({ id: 'b12', title: 'Kun en titel', status: 'want' })
    expect(sample.library.dogEars[2]).toMatchObject({ bookId: 'b1', kind: 'character', characterName: 'Alma' })
    expect(sample.library.goals).toStrictEqual({ currentGoal: 30, goalsByYear: { 2025: 24, 2026: 30 } })
    expect(sample.library.extra).toBe('{"appearance":{"theme":"dark","sizes":[1,2]}}')
  })

  it('keeps an unknown genre as customGenre', () => {
    expect(book('b7')).toMatchObject({ genre: 'other', customGenre: 'Krimi' })
  })

  it('reports each rejected record with its reason', () => {
    expect(sample.rejected).toStrictEqual([
      { kind: 'book', id: 'lists', title: 'Navnet er optaget', reason: 'invalid-id' },
      { kind: 'book', id: 'b14', title: '', reason: 'missing-title' },
      { kind: 'book', id: 'b15', title: 'Sat på pause', reason: 'unknown-status' },
      { kind: 'book', id: 'b16', title: 'Alt for lang forfatter', reason: 'too-large' },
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

  it('shows the books with their readings, texts and dog-ears', () => {
    const { html } = write(sample.library)
    expect(html).toContain('Gemt fra Læsel 30. dec 2026 · 12 bøger · 2 citater · 1 noter · 1 personnoter')
    expect(html).toContain(
      '<p class="m">Ida Lund · Genlæst 2019 · Genlæst 14. aug 2022 · Genlæst 19. mar 2026 · 312 sider · ★★★★★ · ♥</p>',
    )
    expect(html).toContain('<li>“Natten er også en slags dag.” – Alma ♥ <small>Side 12</small></li>')
    // Those being read come first.
    expect(html.indexOf('<h2>Bjerget</h2>')).toBeLessThan(html.indexOf('<h2>Haven om natten</h2>'))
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
    expect(over.rejected.map(({ reason }) => reason)).toStrictEqual(tooLarge.map(() => 'too-large'))

    const ear = { id: 'e1', book: 'b1', kind: 'note', text: text(20_001) }
    expect(read({ books: [plain], ears: [ear] }).rejected).toMatchObject([{ kind: 'dogEar', reason: 'too-large' }])
    expect(read({ other: text(50_000) })).toMatchObject({
      library: { extra: null },
      rejected: [{ kind: 'extra', id: '', title: '', reason: 'too-large' }],
    })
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

/** The same "random" numbers every time, so a failure can be repeated. */
function createRandom(seed: number) {
  let state = seed
  return (below: number) => {
    state = (state * 48_271) % 2_147_483_647
    return state % below
  }
}

it('round-trips many made-up libraries without a single change', () => {
  const random = createRandom(2026)
  const pick = (options: unknown[]) => options[random(options.length)]
  const texts = [
    '',
    ' ',
    'Æ',
    '</script><!--',
    '&amp; &lt;',
    String.raw`\u003c \" \\`,
    '\n\t\r\u2028',
    '📚',
    '"',
    'null',
  ]
  const oddities: unknown[] = [null, true, false, 0, -3, 1.5, 'Roman', [], {}, [[]], { s: 1 }, { toString: 'x' }]
  const proper = new Map<string, unknown[]>(
    Object.entries({
      genre: [...Object.values(values.genres), 'Krimi'],
      gender: Object.values(values.authorGenders),
      motif: Object.values(values.motifs),
      started: ['', '2024', '2024-02-29'],
      finished: ['', '2025', '2025-01-01'],
      foer: [[], [{}], [{ s: '', f: '2020' }], [{ s: '2020' }, { f: '' }]],
      size: [{ w: 1, h: 2.5, d: 3 }],
      ryg: [{ ink: '#000000', m: '#ABCDEF' }],
      color: ['', '#aBc123'],
      mates: [[], ['b1', 'b_2']],
    }),
  )
  const numeric = new Set(['rating', 'pages', 'page'])
  const fieldValue = (name: string) => {
    // Text in these becomes a number on purpose, which the sample covers.
    if (numeric.has(name)) return pick([0, 1, 5, 2.5, -1, true, [], { a: 1 }, 'ca. 3'])
    const usual = proper.get(name) ?? texts
    return pick([...usual, ...usual, ...texts, ...oddities])
  }
  const createRecord = (names: string[], fixed: Fields) => {
    const chosen = [...names, 'constructor', 'legacy', 'new field'].filter(() => random(3) > 0)
    const entries = chosen.map((name): [string, unknown] => [name, fieldValue(name)])
    if (random(4) === 0) entries.push(['__proto__', { polluted: pick(texts) }])
    return Object.fromEntries([...entries, ...Object.entries(fixed)])
  }
  const status = ['want', 'reading', 'read']
  const kinds = Object.values(values.dogEarKinds)
  for (let round = 0; round < 40; round += 1) {
    const books = Array.from({ length: 5 }, (_, index) =>
      createRecord(Object.values(values.bookFields), {
        id: `b${index}`,
        title: `${String(pick(texts))}.`,
        status: pick(status),
      }),
    )
    const ears = Array.from({ length: 5 }, (_, index) =>
      createRecord(Object.values(values.dogEarFields), {
        id: `e${index}`,
        book: `b${random(5)}`,
        kind: pick(kinds),
        text: `${String(pick(texts))}.`,
      }),
    )
    const old = {
      [MARK]: 1,
      gemt: TODAY,
      books,
      ears,
      goal: 1 + random(50),
      goals: { 2026: 1 + random(50) },
      more: pick(oddities),
    }
    const { library, rejected } = readCopy(JSON.stringify(old), values)
    expect(rejected).toStrictEqual([])
    const { json, html } = write(library)
    expect(comparable(JSON.parse(json))).toStrictEqual(comparable(old))
    expect(readCopy(html, values).library).toStrictEqual(library)
  }
})
