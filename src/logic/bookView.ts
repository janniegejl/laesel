// What the view of one book tells about the times it has been read.
import type { Book } from './types'

export interface ReadingLine {
  kind: 'read' | 'reread' | 'started'
  date: string
}

/** Oldest first. What is going on now stands last. */
export function readingLines({ status, finished, started, previousReads = [], readBefore }: Book): ReadingLine[] {
  const dates = previousReads.map((read) => read.finished ?? '')
  if (status === 'read') dates.push(finished ?? '')
  const lines: ReadingLine[] = dates
    .toSorted((a, b) => a.localeCompare(b))
    .map((date, index) => ({ kind: index > 0 || readBefore ? 'reread' : 'read', date }))
  if (status === 'reading' && started) lines.push({ kind: 'started', date: started })
  return lines.filter(({ date }) => date !== '')
}
