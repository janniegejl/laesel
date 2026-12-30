// What the page says about a copy that is about to be put in.
import type { ImportPlan } from './importPlan'

/** Whether there is anything to say yes to. */
export const hasNews = ({ newBooks, newDogEars, importsGoals, unknownParts }: ImportPlan): boolean =>
  newBooks.length > 0 || newDogEars.length > 0 || importsGoals || unknownParts !== null

/** Something is only in the file, also after the import, so she has to keep it. */
export const leavesOut = ({ differing, leftOut, rejected }: ImportPlan): boolean =>
  differing.length > 0 || leftOut.length > 0 || rejected.length > 0
