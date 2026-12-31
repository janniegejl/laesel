// First, as it says there.
import {
  holdFirstSave,
  isList,
  isLookup,
  isSave,
  loseAnswer,
  loseConnectionAfter,
  loseConnectionAt,
  stopWatching,
  watchRequests,
} from './requests'
import { disableNetwork, enableNetwork } from 'firebase/firestore'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { deleteAccount } from '../../src/data/account'
import { exportCopy, planImport, runImport, type ImportProgress } from '../../src/data/copy'
import { copyFormatValues as values } from '../../src/data/copyFormatValues'
import { useAuth } from '../../src/data/auth'
import { useLibrary } from '../../src/data/library'
import { running } from '../../src/data/running'
import { readCopy } from '../../src/logic/legacyCopy'
import sampleHtml from '../fixtures/copy/sample.html?raw'
import sampleJson from '../fixtures/copy/sample.json?raw'
import {
  PASSWORD,
  allOnServer,
  closeClients,
  connect,
  eventually,
  onServer,
  outcomesOf,
  rejectsWith,
  shortenWaits,
  shortenWaitsAfter,
  signUpNew,
  writeUnchecked,
} from './clients'

type Fields = Record<string, unknown>
interface OldCopy extends Fields {
  gemt: string
  books: Fields[]
  ears: Fields[]
}

const { books, loaded, addBook, deleteBook, restoreBook, updateBook } = useLibrary()

let uid = ''
beforeEach(async () => {
  ;({ uid } = await signUpNew())
})
afterEach(() => {
  stopWatching()
  vi.unstubAllGlobals()
})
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

const ignore = () => undefined

async function importCopy(text: string) {
  const progress: ImportProgress[] = []
  await runImport(await planImport(text), (now) => progress.push(now))
  return progress
}

function dataIn(html: string) {
  const start = html.indexOf('>', html.indexOf('<script')) + 1
  return JSON.parse(html.slice(start, html.indexOf('</script>', start))) as OldCopy
}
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
    expect(filename).toMatch(/^Mine-boeger-\d{4}-\d\d-\d\d-kl-\d\d-\d\d\.html$/)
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

  it('moves a library that takes several batches', async () => {
    const text = createCopy(450, 250)
    const progress = await importCopy(text)
    // Three batches of books, two of dog-ears and one of settings.
    expect([...new Set(progress.map(({ done }) => done))]).toEqual([0, 200, 400, 450, 650, 700, 702])
    expect(new Set(progress.map(({ total }) => total))).toEqual(new Set([702]))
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
    await runImport(plan, ignore)
    expect(await onServer(uid, 'books/b1')).toEqual(broken)
  })

  it('brings a book back that was deleted a moment ago, also from a copy made meanwhile', async () => {
    await addBook({ id: 'b1', title: 'Fyret', status: 'want' })
    await eventually(() => expect(loaded.value).toBe(true))
    await deleteBook('b1')
    const { html } = await exportCopy()
    const plan = await planImport(html)
    expect(plan.newBooks.map(({ id }) => id)).toEqual(['b1'])
    await runImport(plan, ignore)
    expect(await onServer(uid, 'books/b1')).toBeDefined()
  })

  it('looks at the file first, so the wrong one changes nothing and is told of without a connection', async () => {
    await addBook({ id: 'b1', title: 'Fyret', status: 'want' })
    await eventually(() => expect(loaded.value).toBe(true))
    const deleted = await deleteBook('b1')
    await rejectsWith(planImport('<html></html>'), 'not-a-copy')
    await restoreBook(deleted)
    expect(books.value).toHaveLength(1)
    loseConnectionAt(() => true)
    await rejectsWith(planImport('<html></html>'), 'not-a-copy')
  })

  it('names what a newer file has in another version, and leaves it', async () => {
    const old = { id: 'b1', title: 'Fyret', status: 'reading', mood: 1, review: 'Begyndt.' }
    await importCopy(copyOf({ books: [old, { ...old, id: 'b2' }] }))
    const newer = copyOf({
      books: [
        { ...old, review: 'Læst færdig.' },
        { ...old, id: 'b2' },
      ],
    })
    const plan = await planImport(newer)
    expect(plan).toMatchObject({ newBooks: [], skipped: 2, differing: [{ kind: 'book', id: 'b1', title: 'Fyret' }] })
    await runImport(plan, ignore)
    expect(await onServer(uid, 'books/b1')).toMatchObject({ review: 'Begyndt.' })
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
  it('fills in the goals that are missing, also when some were set after the plan', async () => {
    const plan = await planImport(sampleJson)
    await writeUnchecked(uid, 'settings/goals', { goalsByYear: { 2030: 7 } })
    const result = await runImport(plan, ignore)
    expect(result.alreadyThere).toEqual([])
    const goals = (await allOnServer(uid, 'settings')).goals as { goalsByYear: Record<string, number> }
    expect(goals.goalsByYear).toMatchObject({ ...plan.goals?.goalsByYear, 2030: 7 })
  })

  it('takes nothing the second time, and never overwrites', async () => {
    const plan = await planImport(sampleJson)
    // Made on another device after the plan. The plan still says that they are new.
    const own = { id: 'b2', title: 'Min egen', status: 'want' }
    await writeUnchecked(uid, 'books/b2', own)
    await writeUnchecked(uid, 'settings/goals', { currentGoal: 5 })
    expect(await runImport(plan, ignore)).toEqual({
      saved: 16,
      refused: [],
      alreadyThere: [
        { kind: 'book', id: 'b2', title: plan.newBooks.find(({ id }) => id === 'b2')?.title },
        { kind: 'goal', id: '', title: '' },
      ],
    })
    await writeUnchecked(uid, 'dogEars/e1', { id: 'e1', bookId: 'b1', kind: 'note', text: 'Rettet.' })
    const before = await Promise.all(['books', 'dogEars', 'settings'].map((name) => allOnServer(uid, name)))
    expect(before[0]?.b2).toEqual(own)
    // Her own goal stands, and the years she had none for are filled in.
    expect(before[2]?.goals).toEqual({ currentGoal: 5, goalsByYear: plan.goals?.goalsByYear })

    const again = await planImport(sampleJson)
    expect(again).toMatchObject({ newBooks: [], newDogEars: [], skipped: 16, importsGoals: false, leftOut: ['goals'] })
    expect(again.differing.map(({ id }) => id)).toEqual(['b2', 'e1'])
    await runImport(again, ignore)
    await runImport(plan, ignore)
    const after = await Promise.all(['books', 'dogEars', 'settings'].map((name) => allOnServer(uid, name)))
    expect(after).toEqual(before)
  })

  it('never overwrites what arrives while a batch is on its way', async () => {
    shortenWaits('pauses')
    const plan = await planImport(createCopy(5))
    const own = { id: 'b2', title: 'Min egen', status: 'want' }
    let isWritten = false
    watchRequests(async (url) => {
      if (!isSave(url) || isWritten) return
      isWritten = true
      await writeUnchecked(uid, 'books/b2', own)
    })
    expect(await runImport(plan, ignore)).toMatchObject({ saved: 16, refused: [], alreadyThere: [{ id: 'b2' }] })
    expect(await onServer(uid, 'books/b2')).toEqual(own)
    expect(await countOnServer()).toEqual([5, 10])
  })

  it('knows its own records again when the answer was lost', async () => {
    shortenWaits('pauses')
    const plan = await planImport(createCopy(5))
    loseAnswer(isSave)
    expect(await runImport(plan, ignore)).toEqual({ saved: 17, refused: [], alreadyThere: [] })
  })

  it('gives a record that is changed all the time for what it is, and saves its dog-ears', async () => {
    shortenWaits('pauses')
    const plan = await planImport(createCopy(5))
    let version = 0
    const change = () => writeUnchecked(uid, 'books/b2', { id: 'b2', title: `Min ${++version}`, status: 'want' })
    await change()
    watchRequests((url) => (isSave(url) ? change() : undefined))
    expect(await runImport(plan, ignore)).toMatchObject({ saved: 16, refused: [], alreadyThere: [{ id: 'b2' }] })
    expect(await onServer(uid, 'books/b2')).toMatchObject({ title: `Min ${version}` })
    expect(await countOnServer()).toEqual([5, 10])
  })

  it('goes on where it stopped when the same file is imported again', async () => {
    shortenWaits('pauses')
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
    await runImport(plan, ignore)
    expect(contentOf(dataIn((await exportCopy()).html))).toStrictEqual(contentOf(JSON.parse(text) as OldCopy))
  })

  it('names the records that the database refuses, and saves all the others', async () => {
    shortenWaits('pauses')
    const plan = await planImport(createCopy(100))
    const [long, reserved, odd] = plan.newBooks.slice(70, 73)
    if (!long || !reserved || !odd) throw new Error('There are no such books')
    // What a mistake in the app could let through. Each gets another code. Each book has two dog-ears.
    long.title = 'x'.repeat(501)
    reserved.id = '__b71__'
    Object.assign(odd, { __odd__: 1 })
    const progress: ImportProgress[] = []
    expect(await runImport(plan, (now) => progress.push(now))).toEqual({
      saved: 293,
      refused: [
        { kind: 'book', id: 'b70', title: 'x'.repeat(100) },
        { kind: 'book', id: '__b71__', title: reserved.title },
        { kind: 'book', id: 'b72', title: odd.title },
        ...[70, 71, 72, 170, 171, 172].map((index) => ({
          kind: 'dogEar',
          id: `e${index}`,
          title: `Sætning ${index} 📚`,
        })),
      ],
      alreadyThere: [],
    })
    expect(progress.at(-1)).toEqual({ done: 302, total: 302 })
    expect(await countOnServer()).toEqual([97, 194])
    expect(await allOnServer(uid, 'settings')).toHaveProperty('goals')
  })

  it('does not save the copy of one user with another', async () => {
    const plan = await planImport(sampleJson)
    ;({ uid } = await signUpNew())
    await rejectsWith(runImport(plan, ignore), 'signed-out')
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
    await expect(runImport(plan, ignore)).rejects.toMatchObject({ code: 'signed-out' })
    expect(saves).toBeLessThan(3)
    expect(await countOnServer()).toEqual([0, 0])
    expect(Object.keys(await allOnServer(first, 'dogEars'))).toEqual([])
  })
})

// The first question of an import is whether there is a connection, and the second is about its first batch.
it.each([
  ['while everything is read', 1],
  ['while the last record is saved', 2],
])('says that the user is signed out %s, and does not blame the records', async (_when, lookup) => {
  const plan = await planImport(copyOf({ books: [{ id: 'b1', title: 'Fyret', status: 'read' }] }))
  let lookups = 0
  watchRequests(async (url) => {
    if (isLookup(url)) lookups += 1
    if (isLookup(url) && lookups === lookup) await useAuth().signOut()
  })
  await rejectsWith(runImport(plan, ignore), 'signed-out')
  expect(await countOnServer()).toEqual([0, 0])
})

describe('exportCopy', () => {
  it('has a change made a moment ago', async () => {
    await addBook({ id: 'own', title: 'Fyret', status: 'want' })
    await updateBook('own', { rating: 4 })
    const { library } = readCopy((await exportCopy()).html, values)
    expect(library.books).toEqual([{ id: 'own', title: 'Fyret', status: 'want', rating: 4 }])
  })

  it('has a deleted book that can still be brought back, and tells how many there are', async () => {
    await addBook({ id: 'garden', title: 'Haven', status: 'want' })
    await addBook({ id: 'lighthouse', title: 'Fyret', status: 'want' })
    await eventually(() => expect(loaded.value).toBe(true))
    const deleted = await deleteBook('garden')
    const { html, waitingToBeDeleted } = await exportCopy()
    expect([dataIn(html).books.length, waitingToBeDeleted]).toEqual([2, 1])
    await restoreBook(deleted)
    expect((await exportCopy()).waitingToBeDeleted).toBe(0)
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
    shortenWaits('saving')
    await disableNetwork(connect().database)
    await addBook({ id: 'own', title: 'Fyret', status: 'want' })
    await rejectsWith(exportCopy(), 'unsaved-changes')
    await rejectsWith(planImport(sampleJson), 'unsaved-changes')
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
  await rejectsWith(runImport(plan, ignore), 'offline')
  await rejectsWith(exportCopy(), 'offline')
  expect(performance.now() - started).toBeLessThan(2000)
})

describe('one at a time', () => {
  const withPassword = { method: 'password', password: PASSWORD } as const

  it('refuses everything else at once, for the whole time, and tells what is running', async () => {
    const text = createCopy(5)
    await importCopy(text)
    const plan = await planImport(createCopy(6))
    const jobs = {
      plan: () => planImport(text),
      import: () => runImport(plan, ignore),
      export: () => exportCopy(),
      deletion: () => deleteAccount(withPassword),
    }
    for (const [name, work] of [
      ['export', jobs.export],
      ['import', jobs.plan],
      ['import', jobs.import],
      ['deletion', jobs.deletion],
    ] as const) {
      expect(running.value).toBeNull()
      let refusals: Promise<unknown[]> | undefined
      watchRequests(async (url) => {
        // In the middle of reading everything, or of deleting it.
        if (!isList(url)) return
        refusals ??= outcomesOf(Object.values(jobs).map((job) => job()))
        await refusals
      })
      const first = work()
      expect(running.value).toBe(name)
      await first
      expect(await refusals).toMatchObject(Object.keys(jobs).map(() => ({ code: `${name}-running` })))
    }
    expect(running.value).toBeNull()
    expect(await countOnServer()).toEqual([0, 0])
  })

  it('does not begin while a batch that was given up can still arrive', async () => {
    const plan = await planImport(createCopy(5))
    const theImport = holdFirstSave()
    shortenWaitsAfter(theImport.caught, 'answers', 'saving')
    await rejectsWith(runImport(plan, ignore), 'import-interrupted')
    // It would be without the books that come a moment later.
    await rejectsWith(exportCopy(), 'unsaved-changes')
    vi.unstubAllGlobals()
    theImport.release()
    await exportCopy()

    const next = await planImport(createCopy(6))
    const theDeletion = holdFirstSave()
    shortenWaitsAfter(theDeletion.caught, 'answers', 'saving')
    await rejectsWith(deleteAccount(withPassword), 'deletion-interrupted')
    // These would lose their books when the deletion arrives.
    await rejectsWith(planImport(createCopy(6)), 'unsaved-changes')
    await rejectsWith(runImport(next, ignore), 'unsaved-changes')
    vi.unstubAllGlobals()
    theDeletion.release()
    await importCopy(createCopy(6))
    expect(await countOnServer()).toEqual([6, 12])
  })
})
