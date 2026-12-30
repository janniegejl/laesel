import { computed, shallowRef, type ComputedRef, type ShallowRef } from 'vue'
import type { BookDraft } from '../logic/bookForm'
import type { DogEarDraft } from '../logic/dogEars'

interface KeptDogEar {
  /** The user who wrote it. Nobody else may see it. */
  uid: string
  /** The dog-ear it was written on, or an empty text for a new one. */
  id: string
  draft: DogEarDraft
}

/** Text from the form for a dog-ear, only in memory too. */
const keptDogEars = shallowRef<readonly KeptDogEar[]>([])

const dropDogEar = (uid: string, id: string) => {
  keptDogEars.value = keptDogEars.value.filter((kept) => kept.uid !== uid || kept.id !== id)
}
const keepDogEar = (uid: string, id: string, draft: DogEarDraft) => {
  dropDogEar(uid, id)
  keptDogEars.value = [...keptDogEars.value, { uid, id, draft: { ...draft } }]
}
const keptDogEar = (uid: string, id: string): DogEarDraft | undefined =>
  keptDogEars.value.find((kept) => kept.uid === uid && kept.id === id)?.draft

/** What stood in a book form that was closed without being saved. */
export interface KeptDraft {
  /** The user who wrote it. Nobody else may see it. */
  uid: string
  /** The stored book, or undefined for a new one. */
  bookId: string | undefined
  /** The id the new book is to have. */
  newId: string | undefined
  draft: BookDraft
}

/**
 * Only in memory, as nothing may be left on a shared computer. They stay when she is signed out in another tab, and
 * Min bogreol opens the form with them again when the same user is back.
 */
const drafts = shallowRef<readonly KeptDraft[]>([])

const keep = (draft: KeptDraft) => {
  drafts.value = [...drafts.value, draft]
}
/** The form is open again, so it has the text now. */
const drop = (draft: KeptDraft) => {
  drafts.value = drafts.value.filter((other) => other !== draft)
}

interface Offer {
  draft: KeptDraft
  /** It was written in the form of a book that she has deleted, so it goes with the book. */
  isBookDeleted: boolean
  /** Takes its message away. */
  onWithdrawn: (() => void) | undefined
}

/** Text that is only behind Fortryd in a message. It opens no form, but it is just as easy to lose. */
const offers = shallowRef<readonly Offer[]>([])
/** The message was taken away for her, and not because its time was over. */
let isSecured = false

const hasText = computed(() => drafts.value.length > 0 || offers.value.length > 0 || keptDogEars.value.length > 0)

type OfferOptions = Partial<Pick<Offer, 'isBookDeleted' | 'onWithdrawn'>>
const offer = (draft: KeptDraft, { isBookDeleted = false, onWithdrawn }: OfferOptions = {}) => {
  offers.value = [...offers.value, { draft, isBookDeleted, onWithdrawn }]
}
const withdraw = (draft: KeptDraft) => {
  offers.value = offers.value.filter((other) => other.draft !== draft)
}
const withdrawOffers = (uid: string, id: string) => {
  const outdated = offers.value.filter(({ draft }) => draft.uid === uid && (draft.bookId ?? draft.newId) === id)
  offers.value = offers.value.filter((one) => !outdated.includes(one))
  outdated.forEach(({ onWithdrawn }) => onWithdrawn?.())
}
const take = (draft: KeptDraft) => {
  withdraw(draft)
  keep(draft)
}
const letGo = (draft: KeptDraft) => {
  const found = offers.value.find((other) => other.draft === draft)
  if (!isSecured || found?.isBookDeleted) withdraw(draft)
}
const secure = () => {
  isSecured = true
}
const keepOffered = () => {
  isSecured = false
  drafts.value = [...drafts.value, ...offers.value.map(({ draft }) => draft)]
  offers.value = []
}
const release = () => {
  if (isSecured) keepOffered()
}

/** The account is gone, so nobody can come back for them. */
const dropAllOf = (uid: string) => {
  drafts.value = drafts.value.filter((draft) => draft.uid !== uid)
  offers.value = offers.value.filter(({ draft }) => draft.uid !== uid)
  keptDogEars.value = keptDogEars.value.filter((kept) => kept.uid !== uid)
}

export interface KeptDrafts {
  keepDogEar: (uid: string, id: string, draft: DogEarDraft) => void
  keptDogEar: (uid: string, id: string) => DogEarDraft | undefined
  dropDogEar: (uid: string, id: string) => void
  /** The form opens with them as soon as it can. */
  drafts: Readonly<ShallowRef<readonly KeptDraft[]>>
  keep: (draft: KeptDraft) => void
  drop: (draft: KeptDraft) => void
  dropAllOf: (uid: string) => void
  /** Also what is only offered. The page must not be closed or loaded again without a question. */
  hasText: ComputedRef<boolean>
  /** It is shown in a message, with `take` on Fortryd and `letGo` when the message is gone. */
  offer: (draft: KeptDraft, options?: OfferOptions) => void
  take: (draft: KeptDraft) => void
  letGo: (draft: KeptDraft) => void
  /** The book was saved or deleted since, so an older text must not be put over it. The messages go too. */
  withdrawOffers: (uid: string, id: string) => void
  /** Call it before the message is taken away for her. Then `letGo` loses nothing until `release` or `keepOffered`. */
  secure: () => void
  /** Keeps what was secured, so the form opens with it. Does nothing when nothing was. */
  release: () => void
  /** The user changes, so nobody can press Fortryd any more. */
  keepOffered: () => void
}

export const useKeptDrafts = (): KeptDrafts => ({
  drafts,
  keep,
  drop,
  dropAllOf,
  hasText,
  offer,
  take,
  letGo,
  withdrawOffers,
  secure,
  release,
  keepOffered,
  keepDogEar,
  keptDogEar,
  dropDogEar,
})
