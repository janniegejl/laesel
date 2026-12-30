import type { LibraryProblem } from '../data/library'
import { libraryProblems } from './errors'

export interface Notice {
  kind: LibraryProblem['kind']
  text: string
}

/** The most important first. */
const KINDS = ['unsent', 'not-saved', 'not-loaded', 'unreadable'] as const

const listFormat = new Intl.ListFormat('da-DK', { type: 'conjunction' })
const quoted = (title: string) => `“${title}”`
const concerns = (titles: readonly string[]) =>
  titles.length > 0 ? ` Det gælder ${listFormat.format(titles.map(quoted))}.` : ''

/** What the page tells about the library, with one line for each kind of problem. */
export function noticesOf(
  problems: readonly LibraryProblem[] | null,
  titleOf: (bookId: string) => string | undefined,
  /** The books whose text is offered to her again, which has a notice of its own. */
  offered: readonly string[] = [],
): Notice[] {
  return KINDS.flatMap((kind): Notice[] => {
    const isOffered = (problem: LibraryProblem) => problem.kind === 'not-saved' && offered.includes(problem.id)
    const found = (problems ?? []).filter((problem) => problem.kind === kind && !isOffered(problem))
    if (found.length === 0) return []
    if (kind === 'unreadable') return [{ kind, text: libraryProblems.unreadable(found.length) }]
    // One list that has stopped is worse than one that is late.
    const isWaiting = found.every((problem) => problem.kind === 'not-loaded' && problem.isWaiting)
    if (isWaiting) return [{ kind, text: libraryProblems.waiting }]
    if (kind !== 'not-saved') return [{ kind, text: libraryProblems[kind] }]
    const isOfDogEars = found.every((problem) => 'collection' in problem && problem.collection === 'dogEars')
    if (isOfDogEars) return [{ kind, text: libraryProblems.dogEarNotSaved }]
    const isOfGoals = found.every((problem) => 'collection' in problem && problem.collection === 'settings')
    if (isOfGoals) return [{ kind, text: libraryProblems.goalNotSaved }]
    const titles = found.map((problem) => ('id' in problem ? titleOf(problem.id) : undefined))
    return [{ kind, text: `${libraryProblems[kind]}${concerns(titles.filter((title) => title !== undefined))}` }]
  })
}
