import { describe, expect, it } from 'vitest'
import {
  changesToSave,
  chooseStatus,
  draftToKeep,
  findProblems,
  isDraftDirty,
  missingDetails,
  newDraft,
  switchYear,
  toFormValues,
  writeDate,
  type BookDraft,
} from '../../src/logic/bookForm'
import type { StoredBook } from '../../src/logic/types'

const today = '2026-12-30'
const choose = (status: StoredBook['status']) => (draft: BookDraft) =>
  chooseStatus(draft, status, { today, unfinished: [] })
const write = (field: 'started' | 'finished', value: string) => (draft: BookDraft) =>
  writeDate(draft, field, value, false)
/** Half of a date, and then Escape and Fortryd. */
const leaveHalf = (field: 'started' | 'finished') => (draft: BookDraft) =>
  draftToKeep(writeDate(draft, field, '', true), [field])

const steps: Record<string, (draft: BookDraft) => BookDraft> = {
  want: choose('want'),
  reading: choose('reading'),
  read: choose('read'),
  switchYear,
  start: write('started', '2026-01-05'),
  noStart: write('started', ''),
  finish: write('finished', '2026-03-07'),
  noFinish: write('finished', ''),
  halfStart: leaveHalf('started'),
  halfFinish: (draft) => (draft.values.knowsOnlyYear ? draft : leaveHalf('finished')(draft)),
}
const names = Object.keys(steps)
const sequences = names.flatMap((a) => names.flatMap((b) => names.map((c) => [a, b, c])))
const run = (book: StoredBook | undefined, sequence: string[]) =>
  sequence.reduce((draft, name) => steps[name]?.(draft) ?? draft, newDraft(book, today))

const other = { id: 'fyret', title: 'Fyret', author: 'Ida Lund', legacy: '{"sprog":"dansk"}' }
const books: StoredBook[] = [
  { ...other, status: 'want' },
  { ...other, status: 'reading', started: '2026-01-02' },
  { ...other, status: 'read' },
  { ...other, status: 'read', started: '2026-01-02', finished: '2026-02-10' },
  { ...other, status: 'read', started: '2024', finished: '2025' },
]
/** The same book after a change on another device. */
const meanwhile: Partial<StoredBook>[] = [
  {},
  { author: 'Otto Falk', status: 'want', started: undefined, finished: undefined },
  { author: 'Otto Falk', status: 'read', started: '2026-02-01', finished: '2026-12-20' },
]

/** What the user sees: no dates for a wish. */
const shown = ({ status, started, finished }: Pick<BookDraft['values'], 'status' | 'started' | 'finished'>) =>
  status === 'want' ? { status } : { status, started, finished }
const readingOf = (book: StoredBook) => shown(toFormValues(book))

/** The first sequence that goes wrong is easier to read than thousands of assertions, and much faster. */
function firstWrong(isRight: (book: StoredBook, sequence: string[]) => boolean) {
  const wrong = books.flatMap((book) => sequences.filter((sequence) => !isRight(book, sequence)).map((s) => [book, s]))
  return wrong[0]
}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

describe('after any three choices of status, year and dates', () => {
  it('the stored book has what the form shows, and nothing else is sent', () => {
    let saved = 0
    const wrong = firstWrong((book, sequence) => {
      const draft = run(book, sequence)
      if (Object.keys(findProblems(draft, today)).length > 0) return true
      saved += 1
      const changes = changesToSave(draft, book)
      const isOnlyReading = Object.keys(changes).every((field) => ['status', 'started', 'finished'].includes(field))
      return isOnlyReading && same(readingOf({ ...book, ...changes }), shown(draft.values))
    })
    expect(wrong).toBeUndefined()
    expect(saved).toBeGreaterThan(3000)
  })

  it('a book that has become a wish keeps no dates, as she could not see them', () => {
    const wrong = firstWrong((book, sequence) => {
      const draft = run(book, sequence)
      if (draft.values.status !== 'want' || book.status === 'want') return true
      const { started, finished } = { ...book, ...changesToSave(draft, book) }
      return started === undefined && finished === undefined
    })
    expect(wrong).toBeUndefined()
    const wish = choose('want')(newDraft(undefined, today))
    expect(changesToSave(wish, undefined)).toStrictEqual({ status: 'want' })
  })

  it('a change on another device survives in every part she has not touched, and gives way in the others', () => {
    const wrong = firstWrong((book, sequence) =>
      meanwhile.every((news) => {
        const stored = { ...book, ...news }
        const draft = run(book, sequence)
        if (Object.keys(findProblems(draft, today)).length > 0) return true
        const result = { ...stored, ...changesToSave(draft, stored) }
        if (result.author !== stored.author) return false
        const { status, started, finished } = draft.values
        // Whatever she did to the dates of a wish, she cannot see them.
        if (status === 'want') return same(readingOf(result), book.status === 'want' ? readingOf(stored) : { status })
        const expected = { ...toFormValues(stored) }
        // Today was only the form's own guess, so a date from the other device is better.
        const isGuess = (field: 'started' | 'finished') =>
          draft.filledIn.includes(field) && news[field] && news[field] !== book[field]
        const isStartHers = started !== (book.started ?? '')
        const isFinishHers = finished !== (book.finished ?? '')
        if (isStartHers && !isGuess('started')) expected.started = started
        if (isFinishHers && !isGuess('finished')) expected.finished = finished
        // A date of hers must not be hidden by a wish.
        const isHidden = stored.status === 'want' && (isStartHers || isFinishHers)
        if (status !== book.status || isHidden) expected.status = status
        return same(readingOf(result), shown(expected))
      }),
    )
    expect(wrong).toBeUndefined()
  })

  it('no date is left that neither she nor the book had', () => {
    const wrong = firstWrong((book, sequence) => {
      const { values } = run(book, sequence)
      if (values.status !== 'reading' || sequence.includes('finish') || book.finished) return true
      return values.finished === ''
    })
    expect(wrong).toBeUndefined()
  })

  it('half a date that is left again changes nothing', () => {
    const wrong = firstWrong((book, sequence) => {
      const draft = run(book, sequence)
      if (!same(steps.halfStart?.(draft).values, draft.values)) return false
      // An empty date that was a year becomes the year again, see below.
      return draft.values.finished === '' || same(steps.halfFinish?.(draft).values, draft.values)
    })
    expect(wrong).toBeUndefined()
  })
})

describe('the draft', () => {
  const [, reading, , finished, years] = books

  it('says nothing about a book that she has not said', () => {
    const { isFavorite, isAudiobook, isBookClub, rating } = newDraft(books[0], today).values
    expect({ isFavorite, isAudiobook, isBookClub, rating }).toEqual({
      isFavorite: false,
      isAudiobook: false,
      isBookClub: false,
      rating: 0,
    })
  })

  it('is touched only where it is different from when it was opened', () => {
    const draft = newDraft(reading, today)
    expect(isDraftDirty(draft)).toBe(false)
    const written = { ...draft, values: { ...draft.values, title: 'Ny', author: 'Ny' } }
    expect(isDraftDirty(written)).toBe(true)
    const takenBack = { ...written, values: { ...written.values, title: 'Fyret' } }
    expect(changesToSave(takenBack, { ...other, status: 'reading', title: 'Andet' })).toStrictEqual({ author: 'Ny' })
  })

  it('does not become a new book when the stored one is gone', () => {
    const draft = { ...newDraft(reading, today) }
    const written = { ...draft, values: { ...draft.values, review: 'God.' } }
    expect(changesToSave(written, undefined)).toStrictEqual({ review: 'God.' })
  })

  it('brings back the date when only the year was a mistake, but not for another year', () => {
    const year = switchYear(newDraft(finished, today))
    expect(year.values).toMatchObject({ finished: '2026', knowsOnlyYear: true })
    expect(switchYear(year).values.finished).toBe('2026-02-10')
    expect(switchYear(write('finished', '2025')(year)).values.finished).toBe('')
    expect(switchYear(write('finished', '2025-05-05')(year)).values.finished).toBe('2025-05-05')
    expect(switchYear(write('finished', '2025-5')(year)).values.finished).toBe('')
    const typedAgain = write('finished', '2026')(write('finished', '2025')(year))
    expect(switchYear(typedAgain).values.finished).toBe('2026-02-10')
  })

  it('brings back a year when a date was a mistake, also from half a date', () => {
    const date = switchYear(newDraft(years, today))
    expect(date.values).toMatchObject({ finished: '', knowsOnlyYear: false })
    expect(switchYear(date).values).toEqual(newDraft(years, today).values)
    expect(draftToKeep(writeDate(date, 'finished', '', true), ['finished']).values.finished).toBe('2025')
    // The date is cleared, and that is her own choice.
    const cleared = write('finished', '')(write('finished', '2025-05-05')(date))
    expect(switchYear(cleared).values.finished).toBe('')
  })

  it('needs a year when she has said that she knows it, also where there was no date', () => {
    const draft = switchYear(newDraft(reading, today))
    expect(findProblems(draft, today)).toEqual({ finished: { kind: 'invalid-year' } })
  })

  it('takes the start of a new book out with the date, and brings it back with it', () => {
    const year = switchYear(choose('read')(newDraft(undefined, today)))
    expect(year.values).toMatchObject({ started: '', finished: '2026' })
    expect(switchYear(year).values).toMatchObject({ started: today, finished: today })
    expect(choose('reading')(year).values).toMatchObject({ started: today, finished: '', knowsOnlyYear: false })
  })

  it('does not put today back in an empty start by itself, nor over a date that is being written', () => {
    const year = switchYear(choose('read')(newDraft(undefined, today)))
    const again = switchYear(choose('read')(choose('want')(year)))
    expect(again.values).toMatchObject({ started: '', finished: '2026', knowsOnlyYear: true })
    expect(switchYear(year, ['started']).values).toMatchObject({ started: '', finished: today })
  })

  it('keeps a year in the start until a whole date is written', () => {
    const draft = newDraft(years, today)
    expect(write('started', '')(draft).values.started).toBe('2024')
    const written = write('started', '2024-05-01')(draft)
    expect(write('started', '')(written).values.started).toBe('')
  })

  it('does not fill in today over a date that is being written', () => {
    const chosen = chooseStatus(newDraft(reading, today), 'read', { today, unfinished: ['finished'] })
    expect(chosen.values).toMatchObject({ status: 'read', finished: '' })
  })

  it('has no complaint about old dates that she has not touched', () => {
    const odd: StoredBook = { ...other, status: 'read', started: '0202-03-14', finished: '0203-03-14' }
    const chosen = choose('reading')(newDraft(odd, today))
    expect(findProblems(chosen, today)).toEqual({})
    expect(findProblems(write('started', '0026-01-01')(chosen), today)).toEqual({ started: { kind: 'invalid-year' } })
  })
})

it('saves her picture of the cover, and takes it away when she removes it', () => {
  const photo = 'data:image/jpeg;base64,AAAA'
  const book: StoredBook = { id: 'a', title: 'Fyret', status: 'want' }
  const draft = newDraft(book, today)
  const taken = { ...draft, values: { ...draft.values, coverPhoto: photo } }
  expect(changesToSave(taken, book)).toStrictEqual({ coverPhoto: photo })

  const stored = { ...book, coverPhoto: photo }
  const open = newDraft(stored, today)
  const removed = { ...open, values: { ...open.values, coverPhoto: '' } }
  expect(changesToSave(removed, stored)).toStrictEqual({ coverPhoto: undefined })
})

it('tells what a read book still lacks for its cover and the figures, and never pages for one she listened to', () => {
  const { values } = newDraft({ id: 'a', title: 'Fyret', status: 'read', rating: 4, genre: 'novel' }, today)
  expect(missingDetails(values)).toEqual(['coverPhoto', 'summary', 'finished', 'pages', 'country', 'authorGender'])
  expect(missingDetails({ ...values, isAudiobook: true })).not.toContain('pages')
})
