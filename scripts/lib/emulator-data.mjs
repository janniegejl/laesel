// The saved test data in .emulator-data/. Good data is only replaced by a complete new copy.
//   current   what the next start opens
//   next      a copy that is being written
//   previous  the copy before the current one
//   damaged   a copy that could not be opened
import { existsSync, statSync } from 'node:fs'
import { readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const placesIn = (folder) => ({
  current: join(folder, 'current'),
  next: join(folder, 'next'),
  previous: join(folder, 'previous'),
  damaged: join(folder, 'damaged'),
})
// The size of every file in the copy. Firebase opens half a file as an empty database without a word.
const SIZES = 'sizes.json'

const readJson = async (...path) => JSON.parse(await readFile(join(...path), 'utf8'))

/** Firebase writes the metadata file last, but does not check what it got from the login emulator. */
async function isComplete(copy) {
  try {
    const { firestore, auth } = await readJson(copy, 'firebase-export-metadata.json')
    const accounts = await readJson(copy, auth.path, 'accounts.json')
    // Copies from before the sizes were saved have no list.
    const sizes = existsSync(join(copy, SIZES)) ? await readJson(copy, SIZES) : {}
    const isWhole = Object.entries(sizes).every(([file, size]) => statSync(join(copy, file)).size === size)
    return isWhole && existsSync(join(copy, firestore.metadata_file)) && !accounts.error
  } catch {
    return false
  }
}

async function saveSizes(copy) {
  const files = (await readdir(copy, { recursive: true })).filter((file) => statSync(join(copy, file)).isFile())
  const sizes = Object.fromEntries(files.map((file) => [file, statSync(join(copy, file)).size]))
  await writeFile(join(copy, SIZES), JSON.stringify(sizes))
}

/** The folder to start from, or undefined the first time. */
export async function openData(folder, tellUser) {
  const { current, next, previous, damaged } = placesIn(folder)
  if (existsSync(current)) {
    if (await isComplete(current)) return current
    if (!(await isComplete(previous))) {
      throw new Error(`Testdata i ${current} kan ikke læses. Flyt mappen for at begynde forfra.`)
    }
    await rm(damaged, { recursive: true, force: true })
    await rename(current, damaged)
    await rename(previous, current)
    await tellUser(`Den nyeste kopi af testdata er beskadiget, så kopien før er åbnet. Den nyeste ligger i ${damaged}.`)
    return current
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
  await saveSizes(next)
  if (existsSync(current)) {
    await rm(previous, { recursive: true, force: true })
    await rename(current, previous)
  }
  await rename(next, current)
}
