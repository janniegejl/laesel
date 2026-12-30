// The paper colours of the folded corner: stops along the fold, as it lies flat and as it rolls up.
export type Stop = readonly [offset: number, color: string]

export const FLAT: readonly Stop[] = [
  [0, '#d8c2b1'],
  [0.05, '#f3e7dc'],
  [0.13, '#fffefb'],
  [0.4, '#faf1e8'],
  [0.8, '#f3e8dd'],
  [1, '#f1e4d8'],
]

export const ROLLED: readonly Stop[] = [
  [0, '#b0927e'],
  [0.09, '#dec8b7'],
  [0.27, '#fff8f0'],
  [0.5, '#f0e0d3'],
  [0.8, '#ddc7b6'],
  [1, '#faf0e6'],
]

export const FOLD_EDGE = '#dcc8b8'
export const FOLD_SHADOW = '#4a2418'
/** The tick: on an empty page, while she writes, and when it is saved. */
export const TICK = { empty: '#a3948b', writing: '#ff9a66', saved: '#b23c0e' } as const
