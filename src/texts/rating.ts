export const rating = {
  outOfFive: (stars: number) => `${stars} af 5 stjerner`,
  none: 'Ingen endnu',
  /** On the same button, when there are stars. */
  remove: 'Fjern stjerner',
} as const
