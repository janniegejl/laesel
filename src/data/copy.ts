// Moving a whole library in from a copy, and out into one.
import { runTransaction, type Transaction } from 'firebase/firestore/lite'
import { AppError } from '../logic/appError'
import { toBackup, type StoredDocument } from '../logic/backup'
import {
  RefusedRecordsError,
  createPlan,
  splitIntoBatches,
  toRecords,
  type ImportPlan as PlanOfCopy,
  type ImportRecord,
  type Shelf,
} from '../logic/importPlan'
import { goalsSchema } from '../logic/schemas'
import { copyFormatValues } from './copyFormatValues'
import {
  codeOf,
  connectToServer,
  finishAllChanges,
  placeOf,
  readEverything,
  requireUid,
  toServerError,
  waitForSavedChanges,
  within,
} from './server'

export interface ImportPlan extends PlanOfCopy {
  /** The user it was made for. */
  uid: string
}

/** How many of the records are saved. */
export interface ImportProgress {
  saved: number
  total: number
}

/**
 * The server takes 18 MiB at a time. Each value takes up a little more on its way than in the 8 MB counted
 * here, at the very most 6 MB for 200 books with every list full.
 */
const BATCH = { count: 200, bytes: 8_000_000 }

/** The database looked at the content and said no. Asking again gives the same answer. */
const REFUSED = ['permission-denied', 'invalid-argument']

function toShelf(documents: StoredDocument[]): Shelf {
  const idsIn = (name: string) => new Set(documents.filter(({ collection }) => collection === name).map(({ id }) => id))
  const setting = (name: string) =>
    documents.find(({ collection, id }) => collection === 'settings' && id === name)?.data
  const goals = setting('goals')
  const unknownParts = setting('legacy') as { legacy?: unknown } | undefined
  return {
    bookIds: idsIn('books'),
    dogEarIds: idsIn('dogEars'),
    goals: goalsSchema.safeParse(goals).data ?? null,
    hasGoals: goals !== undefined,
    unknownParts: unknownParts ? String(unknownParts.legacy) : null,
  }
}

/** Reads the file and compares it with what the server has. Saves nothing. */
export async function planImport(text: string): Promise<ImportPlan> {
  const uid = requireUid()
  await finishAllChanges()
  return { uid, ...createPlan(text, copyFormatValues, toShelf(await readEverything(uid))) }
}

interface Import {
  uid: string
  onSaved: (count: number) => void
}

/** Never overwrites: the server only takes the batch if what was missing a moment ago is still missing. */
async function saveBatch(uid: string, records: ImportRecord[]) {
  const places = records.map((record) => ({ record, place: placeOf(uid, record.path) }))
  const save = async (transaction: Transaction) => {
    const found = await Promise.all(places.map(async ({ place }) => (await transaction.get(place)).exists()))
    places
      .filter((_, index) => !found[index])
      .forEach(({ record, place }) => transaction.set(place, { ...record.data }))
  }
  // Without a connection three attempts take a few seconds, and the usual five take ten.
  await runTransaction(connectToServer(), save, { maxAttempts: 3 })
}

/** A refused batch is split in two until the records that are to blame stand alone. Gives those back. */
async function saveOrSplit(records: ImportRecord[], { uid, onSaved }: Import): Promise<ImportRecord[]> {
  // Otherwise everything would be refused, one record at a time.
  if (requireUid() !== uid) throw new AppError('signed-out')
  try {
    await within(saveBatch(uid, records))
  } catch (error) {
    if (!REFUSED.includes(codeOf(error))) throw error
    if (records.length === 1) return records
    const middle = Math.ceil(records.length / 2)
    const first = await saveOrSplit(records.slice(0, middle), { uid, onSaved })
    return [...first, ...(await saveOrSplit(records.slice(middle), { uid, onSaved }))]
  }
  onSaved(records.length)
  return []
}

async function saveAll(records: ImportRecord[], to: Import): Promise<ImportRecord[]> {
  const refused: ImportRecord[] = []
  for (const batch of splitIntoBatches(records, BATCH)) refused.push(...(await saveOrSplit(batch, to)))
  return refused
}

/**
 * Done when the server has everything. If it is interrupted, what is saved stays, and the same file can be
 * imported again. Throws RefusedRecordsError at the end when some of the records could not be saved.
 */
export async function runImport(plan: ImportPlan, onProgress: (progress: ImportProgress) => void): Promise<void> {
  const { uid } = plan
  if (requireUid() !== uid) throw new AppError('signed-out')
  const { books, dogEars, settings } = toRecords(plan)
  await finishAllChanges()
  const { bookIds } = toShelf(await readEverything(uid))

  const progress = { saved: 0, total: books.length + dogEars.length + settings.length }
  const onSaved = (count: number) => {
    progress.saved += count
    onProgress({ ...progress })
  }
  onSaved(0)
  try {
    const refusedBooks = await saveAll(books, { uid, onSaved })
    // A dog-ear is never saved without its book, which can also have been deleted since the plan was made.
    const missing = new Set(refusedBooks.map(({ id }) => id))
    const onShelf = new Set([...bookIds, ...books.map(({ id }) => id).filter((id) => !missing.has(id))])
    const refusedDogEars = await saveAll(
      dogEars.filter(({ bookId }) => onShelf.has(bookId)),
      { uid, onSaved },
    )
    const homeless = dogEars.filter(({ bookId }) => !onShelf.has(bookId))
    const refusedSettings = await saveAll(settings, { uid, onSaved })
    const refused = [...refusedBooks, ...homeless, ...refusedDogEars, ...refusedSettings]
    if (refused.length > 0) throw new RefusedRecordsError(refused.map(({ kind, id, title }) => ({ kind, id, title })))
  } catch (error) {
    const problem = toServerError(error)
    throw ['offline', 'unknown'].includes(problem.code) ? new AppError('import-interrupted', error) : problem
  }
}

/** The date here and now, not the one in Greenwich. */
function today(): string {
  const now = new Date()
  const twoDigits = (value: number) => String(value).padStart(2, '0')
  return `${now.getFullYear()}-${twoDigits(now.getMonth() + 1)}-${twoDigits(now.getDate())}`
}

export interface ExportedCopy {
  filename: string
  html: string
  /** How many things the app cannot show. They are in the file all the same. */
  unreadable: number
}

/**
 * Everything the server has. Fails when there are changes in this tab that it does not have. A deleted book
 * that can still be brought back is in the copy.
 */
export async function exportCopy(): Promise<ExportedCopy> {
  const uid = requireUid()
  await waitForSavedChanges()
  const date = today()
  return { filename: `Mine-boeger-${date}.html`, ...toBackup(await readEverything(uid), date, copyFormatValues) }
}
