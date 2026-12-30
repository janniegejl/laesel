// What the page says about a copy that is about to be put in.
import type { ImportPlan } from './importPlan'

/** Whether there is anything to say yes to. */
export const hasNews = ({ newBooks, newDogEars, importsGoals, unknownParts }: ImportPlan): boolean =>
  newBooks.length > 0 || newDogEars.length > 0 || importsGoals || unknownParts !== null

/** How much is only in the file, also after the import, so she has to keep it. */
export const leftOutCount = ({ differing, leftOut, rejected }: ImportPlan): number =>
  differing.length + leftOut.length + rejected.length
