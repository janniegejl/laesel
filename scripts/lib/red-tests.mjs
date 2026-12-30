// Makes the output of red tests short, as Claude reads all of it each time. The whole text is saved in .cache/.
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { stripVTControlCharacters } from 'node:util'
import { root } from './step-tools.mjs'

/** One changed word can turn many tests red for the same reason. Only the first ones are explained. */
const MAX_EXPLAINED = 5
const MAX_LENGTH = 200
// Together with the name of the test, an error takes at most 15 lines.
const MAX_LINES = 11
const MAX_PLACES = 3

/** A line that says where the error came from. */
const PLACE = /^\s+at /
const NOT_OURS = /node_modules\/|node:|<anonymous>/
const folder = resolve(root)
const HERE = [`${pathToFileURL(folder).href}/`, `${folder}/`]

const cut = (line) => (line.length > MAX_LENGTH ? `${line.slice(0, MAX_LENGTH)}…` : line)

/** Vue's test library puts the whole page in the error, up to the lines that say where. */
function withoutPage(text) {
  const start = text.indexOf('within: <')
  if (start === -1) return text
  const length = text.slice(start).search(/\n +at /)
  return `${text.slice(0, start)}within: (siden er udeladt)${length === -1 ? '' : text.slice(start + length)}`
}

/** `isEnd`: the reason stands at the end, as in what a program said before it stopped. */
export function shorten(text, { isEnd = false } = {}) {
  const local = HERE.reduce((left, here) => left.replaceAll(here, ''), withoutPage(stripVTControlCharacters(text)))
  const lines = local.split('\n').filter((line) => line.trim())
  const said = lines.filter((line) => !PLACE.test(line))
  const places = lines.filter((line) => PLACE.test(line) && !NOT_OURS.test(line)).slice(0, MAX_PLACES)
  return [...(isEnd ? said.slice(-MAX_LINES) : said.slice(0, MAX_LINES)), ...places].map(cut)
}

/**
 * For a finding with `details`, the whole text about an error. `name` is that of the step, which gets a file of its
 * own. A step that is green has none, so nobody reads an old one.
 */
export async function shortenDetails(name, { findings, notes = [], ...report }) {
  const place = `.cache/red-${name}.txt`
  const file = join(root, place)
  await rm(file, { force: true })
  if (!findings.some(({ details }) => details)) return { ...report, findings, notes }

  await mkdir(dirname(file), { recursive: true })
  const texts = findings.map(({ file: where, message, details = '' }) => `${where}\n${message}\n${details}\n`)
  await writeFile(file, stripVTControlCharacters(texts.join('\n')))
  const short = findings.map(({ details, isEnd, message, ...finding }, index) => {
    const lines = details ? shorten(details, { isEnd }) : []
    const headline = cut(message)
    const isExplained = index < MAX_EXPLAINED
    return {
      ...finding,
      message: isExplained ? [headline, ...lines].join('\n') : cut([headline, ...lines.slice(0, 1)].join(' ')),
    }
  })
  return { ...report, findings: short, notes: [...notes, `Hele teksten: ${place} (kan være lang, så søg i den)`] }
}
