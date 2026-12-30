import { expect, it } from 'vitest'
import { libraryProblems } from '../../src/texts/errors'
import { noticesOf } from '../../src/texts/notices'

const titles: Record<string, string> = { a: 'Haven', b: 'Fyret' }
const titleOf = (id: string) => titles[id]

it('has nothing to say without problems', () => {
  expect(noticesOf(null, titleOf)).toEqual([])
})

it('says each kind once, however many there are', () => {
  const notices = noticesOf(
    [
      { kind: 'not-loaded', collection: 'books', isWaiting: false },
      { kind: 'not-loaded', collection: 'dogEars', isWaiting: false },
      { kind: 'unreadable', collection: 'books', id: 'x' },
      { kind: 'unreadable', collection: 'dogEars', id: 'y' },
      { kind: 'unsent' },
    ],
    titleOf,
  )
  expect(notices).toEqual([
    { kind: 'unsent', text: libraryProblems.unsent },
    { kind: 'not-loaded', text: libraryProblems['not-loaded'] },
    { kind: 'unreadable', text: libraryProblems.unreadable(2) },
  ])
})

it('names the books that were not saved, as far as they are still on the shelf', () => {
  const problem = (id: string) => ({ kind: 'not-saved', collection: 'books', id }) as const
  const [one] = noticesOf([problem('a'), problem('b'), problem('gone')], titleOf)
  expect(one?.text).toBe(`${libraryProblems['not-saved']} Det gælder “Haven” og “Fyret”.`)
  expect(noticesOf([problem('gone')], titleOf)[0]?.text).toBe(libraryProblems['not-saved'])
})

it('leaves a book whose text is offered again to the notice about that, and says that a deletion did not happen', () => {
  const problem = (id: string) => ({ kind: 'not-saved', collection: 'books', id }) as const
  expect(noticesOf([problem('a')], titleOf, ['a'])).toEqual([])
  const [left] = noticesOf([problem('a'), problem('b')], titleOf, ['a'])
  expect(left?.text).toContain('Fyret')
  expect(left?.text).not.toContain('Haven')
})

it('only says that the books cannot be loaded when that is known, and otherwise that she can wait', () => {
  const textOf = (...waiting: boolean[]) =>
    noticesOf(
      waiting.map((isWaiting, i) => ({ kind: 'not-loaded', collection: i === 0 ? 'books' : 'dogEars', isWaiting })),
      () => undefined,
    ).map(({ text }) => text)
  expect(textOf(true)).toEqual([libraryProblems.waiting])
  expect(textOf(true, true)).toEqual([libraryProblems.waiting])
  expect(textOf(true, false)).toEqual([libraryProblems['not-loaded']])
})
