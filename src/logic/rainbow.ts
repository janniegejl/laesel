// The rainbow on the shelf, ported from the old app: yellow, green, blue, purple, pink, red, orange and brown by
// the hue in OKLCH, and then the pale, grey and black books from light to dark.
import { coverLook } from './covers'
import type { Book } from './types'

const GREY_AND_PALE = 8

function oklch(color: string): { light: number; chroma: number; hue: number } {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((start) => {
    const part = parseInt(color.slice(start, start + 2), 16) / 255
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4
  })
  const long = Math.cbrt(0.4122214708 * red + 0.5363325363 * green + 0.0514459929 * blue)
  const medium = Math.cbrt(0.2119034982 * red + 0.6806995451 * green + 0.1073969566 * blue)
  const short = Math.cbrt(0.0883024619 * red + 0.2817188376 * green + 0.6299787005 * blue)
  const light = 0.2104542553 * long + 0.793617785 * medium - 0.0040720468 * short
  const a = 1.9779984951 * long - 2.428592205 * medium + 0.4505937099 * short
  const b = 0.0259040371 * long + 0.7827717662 * medium - 0.808675766 * short
  return { light, chroma: Math.hypot(a, b), hue: ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360 }
}

/** The color's place: first which band, then its place within it. */
function placeOf(color: string): [band: number, within: number] {
  const { light, chroma, hue } = oklch(color)
  const isColorless = chroma < 0.03 || (light > 0.93 && chroma < 0.055)
  if (isColorless) return [light > 0.6 ? GREY_AND_PALE : GREY_AND_PALE + 1, -light]
  return [bandOf(hue, light, chroma), bandOf(hue, light, chroma) === 2 ? hue : -light]
}

function bandOf(hue: number, light: number, chroma: number): number {
  const isBrown = hue >= 25 && hue < 115 && light < 0.55 && chroma < 0.13
  if (isBrown) return 7
  if (hue >= 330 || hue < 12) return 4
  const upTo = [34, 78, 112, 172, 275, 330]
  const bands = [5, 6, 0, 1, 2, 3]
  return bands[upTo.findIndex((end) => hue < end)] ?? 4
}

/** A new list. Books of the same color keep the order they came in. */
export function rainbowSorted<Item extends Book>(books: readonly Item[]): Item[] {
  return books
    .map((book) => ({ book, place: placeOf(coverLook(book).background) }))
    .toSorted((a, b) => a.place[0] - b.place[0] || a.place[1] - b.place[1])
    .map(({ book }) => book)
}
