// Moving a whole library in from a copy, and out into one.
import { getDoc, runTransaction, type Transaction } from 'firebase/firestore/lite'
import { AppError } from '../logic/appError'
import { toBackup, type StoredDocument } from '../logic/backup'
import { toDateText } from '../logic/dates'
import {
  createPlan,
  hasOtherGoals,
  hasSameContent,
  missingGoals,
  readFile,
  splitIntoBatches,
  toRecords,
  type ImportPlan as PlanOfCopy,
  type ImportRecord,
  type RecordName,
  type Shelf,
} from '../logic/importPlan'
import { readStoredGoals } from '../logic/storedDocuments'
import { copyFormatValues } from './copyFormatValues'
import { booksWaitingToBeDeleted } from './library'
import { runAlone } from './running'
import {
  codeOf,
  connectToServer,
  finishAllChanges,
  placeOf,
  readEverything,
  requireSame,
  requireUid,
  send,
  toServerError,
  waitForSavedChanges,
  within,
} from './server'

export interface ImportPlan extends PlanOfCopy {
  /** The user it was made for. */
  uid: string
}

/** How many of the records are dealt with: saved, refused or there already. */
export interface ImportProgress {
  done: number
  total: number
}

export interface ImportResult {
  /** How many of the records the server has now as they are in the copy. */
  saved: number
  /** The database said no to these, or to the book a dog-ear belongs to. */
  refused: RecordName[]
  /** Made on another device since the plan, and different from the copy. They are left as they are. */
  alreadyThere: RecordName[]
}

/**
 * The server takes 18 MiB at a time. Each value takes up a little more on its way than in the 8 MB counted
 * here, at the very most 6 MB for 200 books with every list full.
 */
const BATCH = { count: 200, bytes: 8_000_000 }

/**
 * The database looked at the content and said no. Asking again gives the same answer. The last one is what the
 * lite library makes of INVALID_ARGUMENT from the server. It also stands for a document that is changed
 * all the time, so a single record is looked up before it is called refused.
 */
const REFUSED = ['permission-denied', 'invalid-argument', 'failed-precondition']

function toShelf(documents: StoredDocument[]): Shelf {
  const allIn = (name: string) =>
    new Map(documents.filter(({ collection }) => collection === name).map(({ id, data }) => [id, data]))
  const setting = (name: string) =>
    documents.find(({ collection, id }) => collection === 'settings' && id === name)?.data
  const goals = setting('goals')
  const unknownParts = setting('legacy') as { legacy?: unknown } | undefined
  return {
    books: allIn('books'),
    dogEars: allIn('dogEars'),
    goals: readStoredGoals(goals)?.item ?? null,
    hasGoals: goals !== undefined,
    unknownParts: unknownParts ? String(unknownParts.legacy) : null,
  }
}

async function compareWithServer(text: string): Promise<ImportPlan> {
  // The wrong file must change nothing, and is wrong without a connection too.
  readFile(text, copyFormatValues)
  const uid = requireUid()
  await finishAllChanges()
  return { uid, ...createPlan(text, copyFormatValues, toShelf(await readEverything(uid))) }
}

/** Reads the file and compares it with what the server has. Saves nothing. */
export const planImport = (text: string): Promise<ImportPlan> => runAlone('import', () => compareWithServer(text))

/**
 * Never overwrites: the server only takes the batch if what was missing a moment ago is still missing.
 * Gives back the records that something else stood in the place of.
 */
async function saveBatch(uid: string, records: ImportRecord[]): Promise<ImportRecord[]> {
  const save = async (transaction: Transaction) => {
    const places = await Promise.all(
      records.map(async (record) => ({ record, found: await transaction.get(placeOf(uid, record.path)) })),
    )
    const [there, missing] = [
      places.filter(({ found }) => found.exists()),
      places.filter(({ found }) => !found.exists()),
    ]
    missing.forEach(({ record, found }) => transaction.set(found.ref, { ...record.data }))
    // The goals are one document with a goal for each year, so what is missing in it is filled in.
    const unfilled = there.filter(({ record, found }) => {
      const own = record.kind === 'goal' ? readStoredGoals(found.data())?.item : undefined
      if (!own) return true
      const added = missingGoals(record.data, own)
      if (added) transaction.set(found.ref, added, { merge: true })
      // Told as being there already, when not all of the copy's goals could be taken.
      return hasOtherGoals(record.data, own)
    })
    // The same one is from this import, when the answer to an earlier attempt was lost.
    return unfilled
      .filter(({ record, found }) => record.kind === 'goal' || !hasSameContent(record.data, found.data()))
      .map(({ record }) => record)
  }
  // Without a connection three attempts take a few seconds, and the usual five take ten.
  return send(runTransaction(connectToServer(), save, { maxAttempts: 3 }))
}

/** Undefined when there is nothing in the record's place, or when there can never be. */
async function findOnServer(uid: string, { path }: ImportRecord): Promise<object | undefined> {
  try {
    return (await within(getDoc(placeOf(uid, path)), 'short')).data()
  } catch (error) {
    if (REFUSED.includes(codeOf(error))) return undefined
    throw error
  }
}

class Import {
  private done = 0
  readonly refused: ImportRecord[] = []
  readonly alreadyThere: ImportRecord[] = []

  constructor(
    private readonly uid: string,
    private readonly total: number,
    private readonly onProgress: (progress: ImportProgress) => void,
  ) {
    this.tell(0)
  }

  private tell(count: number) {
    this.done += count
    this.onProgress({ done: this.done, total: this.total })
  }

  refuse(records: ImportRecord[]) {
    this.refused.push(...records)
    this.tell(records.length)
  }

  async save(records: ImportRecord[]) {
    for (const batch of splitIntoBatches(records, BATCH)) await this.saveOrSplit(batch)
  }

  /** A refused batch is split in two until the records that are to blame stand alone. */
  private async saveOrSplit(records: ImportRecord[]): Promise<void> {
    requireSame(this.uid)
    let left: ImportRecord[]
    try {
      left = await saveBatch(this.uid, records)
    } catch (error) {
      // Without the user everything is refused, and no record is to blame.
      requireSame(this.uid)
      if (!REFUSED.includes(codeOf(error))) throw error
      const [first, ...others] = records
      if (first && others.length === 0) {
        await this.lookUp(first)
        return
      }
      const middle = Math.ceil(records.length / 2)
      await this.saveOrSplit(records.slice(0, middle))
      await this.saveOrSplit(records.slice(middle))
      return
    }
    this.alreadyThere.push(...left)
    this.tell(records.length)
  }

  private async lookUp(record: ImportRecord) {
    const found = await findOnServer(this.uid, record)
    requireSame(this.uid)
    if (!found) {
      this.refuse([record])
      return
    }
    if (!hasSameContent(record.data, found)) this.alreadyThere.push(record)
    this.tell(1)
  }

  result(): ImportResult {
    const names = (records: ImportRecord[]) => records.map(({ kind, id, title }): RecordName => ({ kind, id, title }))
    const [refused, alreadyThere] = [names(this.refused), names(this.alreadyThere)]
    return { saved: this.total - refused.length - alreadyThere.length, refused, alreadyThere }
  }
}

async function saveEverything(plan: ImportPlan, onProgress: (progress: ImportProgress) => void): Promise<ImportResult> {
  const { uid } = plan
  requireSame(uid)
  const { books, dogEars, settings } = toRecords(plan)
  await finishAllChanges()
  const shelf = toShelf(await readEverything(uid))
  const work = new Import(uid, books.length + dogEars.length + settings.length, onProgress)
  try {
    await work.save(books)
    // A dog-ear is never saved without its book, which can also have been deleted since the plan was made.
    const refused = new Set(work.refused.map(({ id }) => id))
    const onShelf = new Set([...shelf.books.keys(), ...books.map(({ id }) => id).filter((id) => !refused.has(id))])
    work.refuse(dogEars.filter(({ bookId }) => !onShelf.has(bookId)))
    await work.save(dogEars.filter(({ bookId }) => onShelf.has(bookId)))
    await work.save(settings)
  } catch (error) {
    const problem = toServerError(error)
    throw ['offline', 'unknown'].includes(problem.code) ? new AppError('import-interrupted', error) : problem
  }
  return work.result()
}

/**
 * Done when every record is dealt with. Look at the result: some of them may not have been saved. Throws when
 * it is interrupted. What is saved then stays, and the same file can be imported again.
 */
export const runImport = (plan: ImportPlan, onProgress: (progress: ImportProgress) => void): Promise<ImportResult> =>
  runAlone('import', () => saveEverything(plan, onProgress))

/** The date and time here, not those in Greenwich. */
function readClock(): { date: string; time: string } {
  const now = new Date()
  const twoDigits = (value: number) => String(value).padStart(2, '0')
  return {
    date: toDateText(now),
    time: `${twoDigits(now.getHours())}-${twoDigits(now.getMinutes())}`,
  }
}

export interface ExportedCopy {
  filename: string
  html: string
  /** How many things the app cannot show. They are in the file all the same. */
  unreadable: number
  /** How many deleted books are in the file, because they can still be brought back. */
  waitingToBeDeleted: number
}

async function writeBackup(): Promise<ExportedCopy> {
  const uid = requireUid()
  await waitForSavedChanges()
  const { date, time } = readClock()
  // With the time, or a second copy from the same day could be taken for the first.
  const filename = `Mine-boeger-${date}-kl-${time}.html`
  const documents = await readEverything(uid)
  const waiting = booksWaitingToBeDeleted()
  const waitingToBeDeleted = documents.filter(({ collection, id }) => collection === 'books' && waiting.has(id)).length
  return { filename, waitingToBeDeleted, ...toBackup(documents, date, copyFormatValues) }
}

/**
 * Everything the server has. Fails when there are changes in this tab that it does not have. A deleted book
 * that can still be brought back is in the copy, and is counted.
 */
export const exportCopy = (): Promise<ExportedCopy> => runAlone('export', writeBackup)
