// First, as it says there.
import { isSave, loseConnectionAfter, loseConnectionAt, stopWatching, watchRequests } from './requests'
import { disableNetwork, enableNetwork } from 'firebase/firestore'
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest'
import { exportCopy, planImport, runImport, type ImportProgress } from '../../src/data/copy'
import { copyFormatValues as values } from '../../src/data/copyFormatValues'
import { useLibrary } from '../../src/data/library'
import { readCopy } from '../../src/logic/legacyCopy'
import sampleHtml from '../fixtures/copy/sample.html?raw'
import sampleJson from '../fixtures/copy/sample.json?raw'
import {
  allOnServer,
  closeClients,
  connect,
  eventually,
  onServer,
  rejectsWith,
  signUpNew,
  writeUnchecked,
} from './clients'

type Fields = Record<string, unknown>
interface OldCopy extends Fields {
  gemt: string
  books: Fields[]
  ears: Fields[]
}

const { books, loaded, addBook, deleteBook, updateBook } = useLibrary()

let uid = ''
beforeEach(async () => {
  ;({ uid } = await signUpNew())
})
afterEach(stopWatching)
afterAll(closeClients)

const copyOf = (parts: object) =>
  JSON.stringify({ [values.mark]: 1, gemt: '2026-12-29', books: [], ears: [], ...parts })

/** Books that use most fields, and dog-ears spread over them. */
function createCopy(count: number, dogEarCount = 2 * count) {
  const createBook = (index: number) => ({
    id: `b${index}`,
    title: `Bog nummer ${index} & en “lang” titel`,
    author: `Forfatter ${index % 90}`,
    status: ['read', 'reading', 'want'][index % 3],
    rating: index % 6,
    pages: 100 + index,
    genre: ['Roman', 'Krimi', 'Essays'][index % 3],
    started: '2024-01-02',
    finished: index % 3 === 0 ? '2024' : '',
    review: `Æblet </script> faldt. ${'Ord og flere ord. '.repeat(30)}`,
    mates: [`b${index + 1}`],
    foer: [{ s: '', f: '2019' }],
    added: 1_772_323_200_000 + index,
    mood: index,
  })
  const createDogEar = (index: number) => ({
    id: `e${index}`,
    book: `b${index % count}`,
    kind: ['citat', 'note'][index % 2],
    text: `Sætning ${index} 📚`,
    page: index % 300,
  })
  const old = {
    books: Array.from({ length: count }, (_, index) => createBook(index)),
    ears: Array.from({ length: dogEarCount }, (_, index) => createDogEar(index)),
    goal: 30,
    goals: { 2025: 24 },
    appearance: { theme: 'dark' },
  }
  return copyOf(old)
}

async function importCopy(text: string) {
  const progress: ImportProgress[] = []
  await runImport(await planImport(text), (now) => progress.push(now))
  return progress
}

const dataIn = (html: string) => JSON.parse(/<script[^>]*>([^<]*)<\/script>/.exec(html)?.[1] ?? 'null') as OldCopy
/** The database gives the records in the order of their ids, and so does the copy. */
const byId = (records: Fields[]) => records.toSorted((a, b) => (String(a.id) < String(b.id) ? -1 : 1))
/** Without the date, which is the only thing that may differ. */
const contentOf = ({ gemt: _date, books: oldBooks, ears, ...rest }: OldCopy) => ({
  ...rest,
  books: byId(oldBooks),
  ears: byId(ears),
})
const countOnServer = async () =>
  Promise.all(['books', 'dogEars'].map(async (name) => Object.keys(await allOnServer(uid, name)).length))

describe('in and out again', () => {
  it('gives the sample back, apart from the date and what was refused', async () => {
    await importCopy(sampleHtml)
    const { html, filename, unreadable } = await exportCopy()
    expect(filename).toMatch(/^Mine-boeger-\d{4}-\d\d-\d\d\.html$/)
    expect(unreadable).toBe(0)

    expect(filename).toContain(dataIn(html).gemt)
    const old = JSON.parse(sampleJson) as OldCopy
    const without = (records: Fields[], ids: string[]) => records.filter(({ id }) => !ids.includes(String(id)))
    // Numbers that the old app had written as text.
    const numbers: Record<string, Fields> = { b2: { rating: 4, pages: 96 }, b4: { page: 120 }, e2: { page: 7 } }
    const asNumbers = (record: Fields) => ({ ...record, ...numbers[String(record.id)] })
    const expected = contentOf({
      ...old,
      books: without(old.books, ['lists', 'b14', 'b15', 'b16']).map(asNumbers),
      ears: without(old.ears, ['e5', 'e6', 'e7', 'e8']).map(asNumbers),
      goals: { 2025: 24, 2026: 30 },
    })
    expect(contentOf(dataIn(html))).toStrictEqual(expected)

    await signUpNew()
    await importCopy(html)
    expect((await exportCopy()).html).toBe(html)
  })

  it('moves 1,000 books with 500 dog-ears', async () => {
    const text = createCopy(1000, 500)
    const progress = await importCopy(text)
    expect(progress.at(0)).toEqual({ saved: 0, total: 1502 })
    expect(progress.at(-1)).toEqual({ saved: 1502, total: 1502 })
    expect(contentOf(dataIn((await exportCopy()).html))).toStrictEqual(contentOf(JSON.parse(text) as OldCopy))
  })
})

describe('planImport', () => {
  it('saves nothing, and tells what will happen', async () => {
    const plan = await planImport(sampleJson)
    expect([plan.newBooks.length, plan.newDogEars.length, plan.skipped, plan.importsGoals]).toEqual([12, 4, 0, true])
    expect(plan.rejected).toHaveLength(9)
    expect(plan.setAside).toHaveLength(10)
    expect(await countOnServer()).toEqual([0, 0])
    expect(await allOnServer(uid, 'settings')).toEqual({})
  })

  it('counts a book that cannot be read as there', async () => {
    const broken = { id: 'b1', title: 'Uden status' }
    await writeUnchecked(uid, 'books/b1', broken)
    const plan = await planImport(sampleJson)
    expect([plan.newBooks.length, plan.skipped]).toEqual([11, 1])
    await runImport(plan, () => undefined)
    expect(await onServer(uid, 'books/b1')).toEqual(broken)
  })

  it('brings a book back that was deleted a moment ago, also from a copy made meanwhile', async () => {
    await addBook({ id: 'b1', title: 'Fyret', status: 'want' })
    await eventually(() => expect(loaded.value).toBe(true))
    await deleteBook('b1')
    const { html } = await exportCopy()
    const plan = await planImport(html)
    expect(plan.newBooks.map(({ id }) => id)).toEqual(['b1'])
    await runImport(plan, () => undefined)
    expect(await onServer(uid, 'books/b1')).toBeDefined()
  })

  it('refuses another file, and a copy with more unknown data than there is room for', async () => {
    await rejectsWith(planImport('<html></html>'), 'not-a-copy')
    await rejectsWith(
      planImport(copyOf({ books: [{ id: 'b1', title: 'x', status: 'read' }], x: 'x'.repeat(50_000) })),
      'copy-too-large',
    )
  })
})

describe('runImport', () => {
  it('takes nothing the second time, and never overwrites', async () => {
    const plan = await planImport(sampleJson)
    // Made on another device after the plan. The plan still says that they are new.
    const own = { id: 'b2', title: 'Min egen', status: 'want' }
    await writeUnchecked(uid, 'books/b2', own)
    await writeUnchecked(uid, 'settings/goals', { currentGoal: 5 })
    await runImport(plan, () => undefined)
    await writeUnchecked(uid, 'dogEars/e1', { id: 'e1', bookId: 'b1', kind: 'note', text: 'Rettet.' })
    const before = await Promise.all(['books', 'dogEars', 'settings'].map((name) => allOnServer(uid, name)))
    expect(before[0]?.b2).toEqual(own)
    expect(before[2]?.goals).toEqual({ currentGoal: 5 })

    const again = await planImport(sampleJson)
    expect(again).toMatchObject({ newBooks: [], newDogEars: [], skipped: 16, importsGoals: false, leftOut: ['goals'] })
    await runImport(again, () => undefined)
    await runImport(plan, () => undefined)
    const after = await Promise.all(['books', 'dogEars', 'settings'].map((name) => allOnServer(uid, name)))
    expect(after).toEqual(before)
  })

  it('goes on where it stopped when the same file is imported again', async () => {
    const text = createCopy(250)
    loseConnectionAfter(1)
    await rejectsWith(importCopy(text), 'import-interrupted')
    expect(await countOnServer()).toEqual([200, 0])
    // Now in the middle of the dog-ears.
    loseConnectionAfter(2)
    await rejectsWith(importCopy(text), 'import-interrupted')
    expect(await countOnServer()).toEqual([250, 200])
    stopWatching()
    const plan = await planImport(text)
    expect([plan.newBooks.length, plan.newDogEars.length, plan.skipped]).toEqual([0, 300, 450])
    await runImport(plan, () => undefined)
    expect(contentOf(dataIn((await exportCopy()).html))).toStrictEqual(contentOf(JSON.parse(text) as OldCopy))
  })

  it('names a record that the database refuses, and saves all the others', async () => {
    const plan = await planImport(createCopy(250))
    const refused = plan.newBooks[70]
    if (!refused) throw new Error('There is no such book')
    // What a mistake in the app could let through. Two dog-ears belong to the book.
    refused.title = 'x'.repeat(501)
    const shown = 'x'.repeat(100)
    await expect(runImport(plan, () => undefined)).rejects.toMatchObject({
      code: 'records-refused',
      records: [
        { kind: 'book', id: 'b70', title: shown },
        { kind: 'dogEar', id: 'e70', title: 'Sætning 70 📚' },
        { kind: 'dogEar', id: 'e320', title: 'Sætning 320 📚' },
      ],
    })
    expect(await countOnServer()).toEqual([249, 498])
    expect(await allOnServer(uid, 'settings')).toHaveProperty('goals')
  })

  it('does not save the copy of one user with another', async () => {
    const plan = await planImport(sampleJson)
    ;({ uid } = await signUpNew())
    await rejectsWith(
      runImport(plan, () => undefined),
      'signed-out',
    )
    expect(await countOnServer()).toEqual([0, 0])
  })

  it('stops at once when the user is another halfway', async () => {
    const plan = await planImport(createCopy(250))
    const first = uid
    let saves = 0
    watchRequests(async (url) => {
      if (isSave(url)) saves += 1
      if (saves === 1 && isSave(url)) ({ uid } = await signUpNew())
    })
    await expect(runImport(plan, () => undefined)).rejects.toMatchObject({ code: 'signed-out' })
    expect(saves).toBeLessThan(3)
    expect(await countOnServer()).toEqual([0, 0])
    expect(Object.keys(await allOnServer(first, 'dogEars'))).toEqual([])
  })
})

describe('exportCopy', () => {
  it('has a change made a moment ago', async () => {
    await addBook({ id: 'own', title: 'Fyret', status: 'want' })
    await updateBook('own', { rating: 4 })
    const { library } = readCopy((await exportCopy()).html, values)
    expect(library.books).toEqual([{ id: 'own', title: 'Fyret', status: 'want', rating: 4 }])
  })

  it('has what the app cannot show, and tells how many', async () => {
    const broken = { id: 'b1', title: 'Uden status' }
    await writeUnchecked(uid, 'books/b1', broken)
    const { html, unreadable } = await exportCopy()
    expect(unreadable).toBe(1)
    expect(dataIn(html).laeselUnreadable).toEqual([{ collection: 'books', id: 'b1', data: broken }])
  })

  it('refuses while a change is only in this tab, and so does an import', async () => {
    await eventually(() => expect(loaded.value).toBe(true))
    await disableNetwork(connect().database)
    await addBook({ id: 'own', title: 'Fyret', status: 'want' })
    await Promise.all([
      rejectsWith(exportCopy(), 'unsaved-changes'),
      rejectsWith(planImport(sampleJson), 'unsaved-changes'),
    ])
    await enableNetwork(connect().database)
    await eventually(async () => expect(await onServer(uid, 'books/own')).toBeDefined())
    expect(books.value).toHaveLength(1)
  })
})

it('says at once when there is no connection', async () => {
  const plan = await planImport(sampleJson)
  loseConnectionAt(() => true)
  const started = performance.now()
  await rejectsWith(planImport(sampleJson), 'offline')
  await rejectsWith(
    runImport(plan, () => undefined),
    'offline',
  )
  await rejectsWith(exportCopy(), 'offline')
  expect(performance.now() - started).toBeLessThan(2000)
})
