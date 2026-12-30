// The drawings on the covers, on 100 x 150 and in one colour, which the book decides. Shown with CoverMotif.
// src/logic/covers.ts decides which one a book gets when nothing is chosen.

export interface MotifPart {
  /** The drawing itself, as the d of an SVG path. */
  readonly d: string
  /** Only the line is drawn, and what it goes around is left open. */
  readonly open?: true
  /** The width of the line. Without it there is none. */
  readonly line?: number
  /** For a window or a highlight: white, this much of it. */
  readonly light?: number
}

const circle = (x: number, y: number, radius: number) =>
  `M${x - radius} ${y}a${radius} ${radius} 0 1 0 ${2 * radius} 0a${radius} ${radius} 0 1 0 ${-2 * radius} 0z`

/** A star with four points. */
const star = (x: number, y: number, radius: number) => {
  const [left, right, top, bottom] = [x - radius, x + radius, y - radius, y + radius]
  return `M${x} ${top}Q${x} ${y} ${right} ${y}Q${x} ${y} ${x} ${bottom}Q${x} ${y} ${left} ${y}Q${x} ${y} ${x} ${top}z`
}

/** Four rows of six, larger further down. */
const dots = [0, 1, 2, 3].flatMap((row) =>
  [0, 1, 2, 3, 4, 5].map((column) => circle(17 + column * 14, 96 + row * 14, 2 + row * 1.1)),
)

export const MOTIFS = {
  sun: [{ d: circle(66, 112, 30) }],
  rainbow: [46, 35, 24, 13].map((radius) => ({ d: circle(50, 150, radius), open: true, line: 5 }) as const),
  waves: [
    { d: 'M0 104q12.5-12 25 0t25 0 25 0 25 0v46H0z' },
    { d: 'M0 122q12.5-12 25 0t25 0 25 0 25 0', open: true, line: 3, light: 0.45 },
  ],
  mountains: [{ d: 'M0 150 38 88l22 34 14-20 26 48z' }],
  dots: [{ d: dots.join('') }],
  sprout: [
    { d: 'M58 150V104M58 132c-16 0-22-10-22-20 14 0 22 8 22 20zM58 118c14 0 20-9 20-18-13 0-20 7-20 18z', line: 3 },
  ],
  door: [{ d: 'M30 150v-34a20 20 0 0 1 40 0v34z' }, { d: circle(62, 130, 2.5), light: 0.8 }],
  moon: [
    { d: 'M58 88a27 27 0 1 0 22 42 23 23 0 0 1-22-42z' },
    { d: star(76, 94, 6) + star(88, 112, 4) + star(24, 98, 4), line: 1.5 },
  ],
  house: [
    { d: 'M22 150v-34l28-24 11 9.5V93h9v16.2l8 6.8v34z' },
    { d: 'M34 119h11v11H34zM55 119h11v11H55z', light: 0.75 },
  ],
  none: [],
} as const satisfies Record<string, readonly MotifPart[]>

export type MotifName = keyof typeof MOTIFS

export const motifParts = (name: MotifName): readonly MotifPart[] => MOTIFS[name]
