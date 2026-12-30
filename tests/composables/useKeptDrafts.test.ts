import { beforeEach, describe, expect, it } from 'vitest'
import { useKeptDrafts, type KeptDraft } from '../../src/composables/useKeptDrafts'
import { newDraft } from '../../src/logic/bookForm'

const { drafts, hasText, keep, dropAllOf, offer, take, letGo, secure, release, keepOffered, withdrawOffers } =
  useKeptDrafts()
const textOf = (uid: string): KeptDraft => ({
  uid,
  bookId: 'a',
  newId: undefined,
  draft: newDraft(undefined, '2026-12-30'),
})

beforeEach(() => {
  dropAllOf('anna')
  release()
})

describe('text that is offered in a message', () => {
  it('counts as something to lose until the message is gone', () => {
    const text = textOf('anna')
    offer(text)
    expect(hasText.value).toBe(true)
    // The form must not open by itself.
    expect(drafts.value).toEqual([])
    letGo(text)
    expect(hasText.value).toBe(false)
  })

  it('opens the form when she takes it', () => {
    const text = textOf('anna')
    offer(text)
    take(text)
    expect(drafts.value).toEqual([text])
    // The message is gone too, which must not take it away again.
    letGo(text)
    expect(drafts.value).toEqual([text])
  })

  it('is kept when the user changes, also what belongs to a deleted book, which is then still there', () => {
    const [text, ofDeleted] = [textOf('anna'), textOf('anna')]
    offer(text)
    offer(ofDeleted, { isBookDeleted: true })
    keepOffered()
    letGo(text)
    letGo(ofDeleted)
    expect(drafts.value).toEqual([text, ofDeleted])
  })

  it('outlives a message that is taken away for her, but not when the book is deleted by that', () => {
    const [text, ofDeleted] = [textOf('anna'), textOf('anna')]
    offer(text)
    offer(ofDeleted, { isBookDeleted: true })
    secure()
    letGo(text)
    letGo(ofDeleted)
    expect(hasText.value).toBe(true)
    expect(drafts.value).toEqual([])
    release()
    expect(drafts.value).toEqual([text])
  })

  it('stays in its message when nothing was taken away', () => {
    offer(textOf('anna'))
    release()
    expect(drafts.value).toEqual([])
  })

  it('is withdrawn with its message when its book is saved or deleted, and no other is', () => {
    const [old, other, added] = [
      textOf('anna'),
      { ...textOf('anna'), bookId: 'b' },
      { ...textOf('anna'), bookId: undefined, newId: 'a' },
    ]
    const withdrawn: string[] = []
    offer(old, { onWithdrawn: () => withdrawn.push('old') })
    offer(other, { onWithdrawn: () => withdrawn.push('other') })
    offer(added, { onWithdrawn: () => withdrawn.push('added') })
    withdrawOffers('anna', 'a')
    expect(withdrawn).toEqual(['old', 'added'])
    withdrawOffers('bo', 'b')
    keepOffered()
    expect(drafts.value).toEqual([other])
  })

  it('goes with the account it belongs to', () => {
    offer(textOf('anna'))
    keep(textOf('anna'))
    dropAllOf('bo')
    expect(hasText.value).toBe(true)
    dropAllOf('anna')
    expect(hasText.value).toBe(false)
  })
})
