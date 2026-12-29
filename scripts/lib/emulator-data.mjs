// The saved test data in .emulator-data/. Good data is only replaced by a complete new copy.
//   current   what the next start opens
//   next      a copy that is being written
//   previous  the copy before the current one
import { existsSync } from 'node:fs'
import { readFile, rename, rm } from 'node:fs/promises'
import { join } from 'node:path'

const placesIn = (folder) => ({
  current: join(folder, 'current'),
  next: join(folder, 'next'),
  previous: join(folder, 'previous'),
})

const readJson = async (...path) => JSON.parse(await readFile(join(...path), 'utf8'))

/** Firebase writes the metadata file last, but does not check what it got from the login emulator. */
async function isComplete(copy) {
  try {
    const { firestore, auth } = await readJson(copy, 'firebase-export-metadata.json')
    const accounts = await readJson(copy, auth.path, 'accounts.json')
    return existsSync(join(copy, firestore.metadata_file)) && !accounts.error
  } catch {
    return false
  }
}

/** The folder to start from, or undefined the first time. */
export async function openData(folder) {
  const { current, next, previous } = placesIn(folder)
  if (existsSync(current)) {
    if (await isComplete(current)) return current
    throw new Error(`Testdata i ${current} kan ikke læses. En ældre kopi kan ligge i ${previous}.`)
  }
  // Only happens when the exchange in promoteData was interrupted.
  for (const copy of [next, previous]) {
    if (await isComplete(copy)) {
      await rename(copy, current)
      return current
    }
  }
  return undefined
}

/** An empty place for a new copy. */
export async function clearNext(folder) {
  const { next } = placesIn(folder)
  await rm(next, { recursive: true, force: true })
  return next
}

/** Makes the new copy the current one. Throws and changes nothing when it is not complete. */
export async function promoteData(folder) {
  const { current, next, previous } = placesIn(folder)
  if (!(await isComplete(next))) throw new Error('the new copy is not complete')
  if (existsSync(current)) {
    await rm(previous, { recursive: true, force: true })
    await rename(current, previous)
  }
  await rename(next, current)
}
