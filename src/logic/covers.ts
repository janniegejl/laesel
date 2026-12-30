// How a book looks when it has no picture of its own, and on the spine. Ported from the old app:
// every number here decides how books already on a shelf look, so change none of them.
import { BOOK_PALETTE, type BookColor } from '../design/bookColors'
import type { Book } from './types'

export type Motif = Exclude<NonNullable<Book['motif']>, 'auto'>

export interface CoverLook {
  background: string
  motifColor: string
  text: string
  /** 0 to 6, from the title and the author. */
  variant: number
  motif: Motif
}

/** The motifs a book can get by itself. The order decides which. */
const AUTO_MOTIFS = ['sun', 'rainbow', 'waves', 'mountains', 'dots', 'sprout', 'door'] as const

type Colors = Omit<BookColor, 'name'>

/** As in the old app, which only counts the first half of characters such as emoji. */
function hash(text: string): number {
  let sum = 0
  for (const character of text) sum = (sum * 31 + character.charCodeAt(0)) | 0
  return Math.abs(sum)
}

const channels = (color: string) => [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16))

const mix = (color: string, target: readonly number[], share: number) =>
  `#${channels(color)
    .map((value, index) => Math.round(value + ((target[index] ?? 0) - value) * share))
    .map((value) => value.toString(16).padStart(2, '0'))
    .join('')}`

/** Relative luminance, as WCAG defines it. */
function luminance(color: string): number {
  const [red = 0, green = 0, blue = 0] = channels(color).map((value) => {
    const part = value / 255
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

function contrast(a: string, b: string): number {
  const [light = 0, dark = 0] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

/** For a color the user has chosen: a palette entry, or motif and text colors that can be seen on it. */
function chosenColors(color: string): Colors {
  const background = color.toLowerCase()
  const entry = BOOK_PALETTE.find((candidate) => candidate.background === background)
  if (entry) return entry
  const isDark = luminance(background) < 0.19
  return {
    background,
    motif: isDark ? mix(background, [255, 255, 255], 0.55) : mix(background, [30, 8, 24], 0.6),
    text: isDark ? '#ffffff' : '#100a12',
  }
}

/** For an index that is always within the list. */
function entryAt<Entry>(list: readonly Entry[], index: number): Entry {
  const entry = list[index]
  if (entry === undefined) throw new RangeError(`No entry ${index}`)
  return entry
}

export function coverLook({ title, author = '', color, motif }: Book): CoverLook {
  const sum = hash(title + author)
  const colors = color ? chosenColors(color) : entryAt(BOOK_PALETTE, sum % BOOK_PALETTE.length)
  const variant = Math.floor(sum / BOOK_PALETTE.length) % AUTO_MOTIFS.length
  return {
    background: colors.background,
    motifColor: colors.motif,
    text: colors.text,
    variant,
    motif: motif && motif !== 'auto' ? motif : entryAt(AUTO_MOTIFS, variant),
  }
}

/** The pictures the old app could show on a cover. */
const PICTURE = /^(forsider\/[\w-]+\.jpg|\/_blob\/[\w-]+)$/

/** The cover look, with the colors of the real cover when there is one and its text can be read. */
export function spineLook(book: Book): CoverLook {
  const look = coverLook(book)
  const { coverImage = '', showDrawnCover, spineColors } = book
  if (!spineColors || showDrawnCover || !PICTURE.test(coverImage)) return look
  if (contrast(spineColors.text, look.background) < 4.5) return look
  return { ...look, text: spineColors.text, motifColor: spineColors.stripe }
}

/** Short stories and graphic novels have a low, thin spine. */
export const isSlimBook = ({ genre }: Book) => genre === 'shortStory' || genre === 'graphicNovel'

const between = (lowest: number, highest: number, value: number) => Math.max(lowest, Math.min(highest, value))

/** In pixels. From the measurements of the book when it has them, otherwise guessed from the pages. */
export function spineSize(book: Book): { height: number; width: number } {
  if (isSlimBook(book)) return { height: 140, width: 16 }
  const { size, pages } = book
  if (size)
    return { height: between(150, 215, 150 + (size.h - 178) * 1.12), width: between(28, 60, 15 + size.d * 1.12) }
  const count = pages || 250
  return { height: between(140, 215, 120 + count / 5), width: between(32, 58, 26 + count / 25) }
}

/** The size of the title on a cover, in percent of the cover's width. Long titles and words get smaller. */
export function coverTitleSize(title: string): number {
  const longestWord = Math.max(...title.split(/[\s-]+/).map((word) => word.length))
  let byLength = 8.5
  if (title.length <= 14) byLength = 17
  else if (title.length <= 28) byLength = 13.5
  else if (title.length <= 55) byLength = 10.5
  const size = between(7, byLength, Math.max(9, 130 / longestWord))
  return Number(size.toFixed(1))
}
