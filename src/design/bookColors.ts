// The only place in TypeScript with book colours. Never reorder or remove entries:
// existing book covers depend on the position of each colour in this list.
export type BookColorName = 'plum' | 'coral' | 'rose' | 'mustard' | 'teal' | 'blue' | 'cream' | 'lilac' | 'red'

export interface BookColor {
  readonly name: BookColorName
  readonly background: string
  readonly motif: string
  readonly text: string
}

export const BOOK_PALETTE: readonly BookColor[] = [
  { name: 'plum', background: '#4a1f3d', motif: '#ff7a3d', text: '#fbeff4' },
  { name: 'coral', background: '#ff9a6b', motif: '#4a1f3d', text: '#2a0f22' },
  { name: 'rose', background: '#f2c4d2', motif: '#c2456b', text: '#3d1230' },
  { name: 'mustard', background: '#e9c15a', motif: '#a8431c', text: '#33170c' },
  { name: 'teal', background: '#1f5c57', motif: '#f0c987', text: '#fdf3e4' },
  { name: 'blue', background: '#2f4a8a', motif: '#ff9fb2', text: '#f3f1ff' },
  { name: 'cream', background: '#efe6da', motif: '#d9502e', text: '#2a1a14' },
  { name: 'lilac', background: '#b79ad6', motif: '#3b1d5c', text: '#23103a' },
  { name: 'red', background: '#a92c2f', motif: '#ffc9a3', text: '#fff3ea' },
]

/** What the user's own colour starts from, before one is chosen. */
export const OWN_COLOR_START = '#7a9e7e'
