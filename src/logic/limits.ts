// How much each field may hold. firestore.rules has the same numbers.
export const LIMITS = {
  title: 500,
  shortText: 500,
  longText: 20_000,
  /** A small picture of the cover, as text. All books are fetched at once, so it is kept small. */
  // Under `legacy`, which is where the version before keeps a field it does not know.
  photo: 40_000,
  legacy: 50_000,
  ids: 500,
  previousReads: 100,
  rating: 5,
  pages: 100_000,
  goal: { min: 1, max: 10_000 },
  goalYear: { min: 1000, max: 9999 },
} as const
