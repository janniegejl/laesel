<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useBackCloses } from '../../composables/useBackCloses'
import { useChosenYear } from '../../composables/useChosenYear'
import { useCloseWarning } from '../../composables/useCloseWarning'
import { useKeptDrafts } from '../../composables/useKeptDrafts'
import { SECONDS_AFTER_DELETING, useToast } from '../../composables/useToast'
import { useAuth } from '../../data/auth'
import { useLibrary } from '../../data/library'
import { draftOf, EMPTY_DRAFT, toDogEar, type DogEarDraft } from '../../logic/dogEars'
import { renamed, sameName } from '../../logic/dogEarView'
import { createId } from '../../logic/ids'
import type { DogEar } from '../../logic/types'
import { booksInYear, shownYear } from '../../logic/years'
import { dogEars as texts } from '../../texts/dogEars'
import { errorText } from '../../texts/errorText'
import AppButton from '../atoms/AppButton.vue'
import AppChip from '../atoms/AppChip.vue'
import ConfirmDialog from '../molecules/ConfirmDialog.vue'
import EmptyState from '../molecules/EmptyState.vue'
import FloatingFold from '../molecules/FloatingFold.vue'
import AppDialog from '../organisms/AppDialog.vue'
import BookStrip from '../organisms/BookStrip.vue'
import CharacterGallery from '../organisms/CharacterGallery.vue'
import DogEarCollection from '../organisms/DogEarCollection.vue'
import DogEarForm from '../organisms/DogEarForm.vue'
import OrphanDogEars from '../organisms/OrphanDogEars.vue'
import FavoriteQuotes from '../organisms/FavoriteQuotes.vue'
import LargeQuote from '../organisms/LargeQuote.vue'
import PageLayout from '../templates/PageLayout.vue'

const { user } = useAuth()
const uid = user.value?.uid ?? ''
const { books, dogEars, loaded, saveDogEar, deleteDogEar, refusedDogEars, forgetRefusedDogEar } = useLibrary()
const { keepDogEar, keptDogEar, dropDogEar } = useKeptDrafts()
const toast = useToast()

const titles = computed(() => new Map(books.value.map(({ id, title }) => [id, title])))
/** Only when everything is here: a book that is still on its way is not gone. */
const orphans = computed(() => dogEars.value.filter(({ bookId }) => !titles.value.has(bookId)))
/** Those she is reading first, then by title. */
const choices = computed(() =>
  books.value.toSorted(
    (a, b) => Number(b.status === 'reading') - Number(a.status === 'reading') || a.title.localeCompare(b.title, 'da'),
  ),
)

const route = useRoute()
const router = useRouter()
const queryOf = (name: string) => {
  const value = route.query[name]
  return typeof value === 'string' ? value : ''
}
/** The tab and the book stand in the address, so the back button leads to where she was. */
const tab = computed(() => (queryOf('tab') === 'favorites' ? 'favorites' : 'all'))
/** An address can hold a book that is gone, or one of another user. */
const book = computed({
  get: () => (titles.value.has(queryOf('book')) ? queryOf('book') : ''),
  set: (id: string) => {
    query.value = ''
    void router.replace({ query: { ...route.query, book: id || undefined } })
  },
})
const showTab = (name: 'all' | 'favorites') =>
  void router.replace({ query: { tab: name === 'favorites' ? name : undefined } })
/** Everything from one book. */
const openBook = (id: string) => {
  query.value = ''
  void router.push({ query: { book: id } })
}

/**
 * Runs when the form is gone from the address too. Before that, a change of the address would be undone by the step
 * back that closes the form.
 */
function afterForm(change: () => void) {
  if (route.query.form === undefined) {
    change()
    return
  }
  const stop = watch(
    () => route.query.form,
    (mark) => {
      if (mark !== undefined) return
      stop()
      change()
    },
  )
}

/** Mixed anew each time she comes to the page. */
const draw = createId()
/** The one she has just folded. */
const newId = ref('')
const query = ref('')
const chosenYear = useChosenYear()
const today = new Date().toLocaleDateString('sv-SE')
const year = computed({
  get: () => shownYear(books.value, chosenYear.value, today),
  set: (chosen) => (chosenYear.value = chosen),
})

// Not every place the app runs in can tell, such as a test.
const narrowScreen = typeof window.matchMedia === 'function' ? window.matchMedia('(max-width: 640px)') : null
const narrow = ref(narrowScreen !== null && narrowScreen.matches)
const onResize = () => (narrow.value = narrowScreen !== null && narrowScreen.matches)
narrowScreen?.addEventListener('change', onResize)

/** The floating button is only there when the one at the top cannot be seen. */
const bar = useTemplateRef<HTMLElement>('bar')
const isBarGone = ref(false)
const watcher =
  typeof IntersectionObserver === 'undefined'
    ? null
    : new IntersectionObserver(([entry]) => {
        isBarGone.value = entry !== undefined && !entry.isIntersecting && entry.boundingClientRect.top < 0
      })
watch(bar, (element) => {
  watcher?.disconnect()
  isBarGone.value = false
  if (element) watcher?.observe(element)
})

/** The dog-ear that is open. Without `saved` it is a new one. A refused one was never taken by the server. */
const open = shallowRef<{ saved?: DogEar; isRefused?: boolean }>()
const draft = ref<DogEarDraft>({ ...EMPTY_DRAFT })
const isSaved = ref(false)
const isDirty = () => {
  const before = open.value?.saved ? draftOf(open.value.saved) : { ...EMPTY_DRAFT, bookId: draft.value.bookId }
  return JSON.stringify(draft.value) !== JSON.stringify(before)
}

function fold() {
  isSaved.value = false
  open.value = {}
  // From one book, that book is chosen already. A kept text keeps its own.
  draft.value = { ...(keptDogEar(uid, '') ?? { ...EMPTY_DRAFT, bookId: book.value }) }
}
function edit(saved: DogEar) {
  isSaved.value = false
  open.value = { saved }
  draft.value = { ...(keptDogEar(uid, saved.id) ?? draftOf(saved)) }
}
/** What she has not saved stays for as long as the tab is open. */
function keepText() {
  if (!open.value || open.value.isRefused || isSaved.value) return
  const id = open.value.saved?.id ?? ''
  if (isDirty()) keepDogEar(uid, id, draft.value)
  else dropDogEar(uid, id)
}
/** The refused text that she is asked about, before it is thrown away. */
const toForget = ref('')
function close() {
  if (open.value?.isRefused && !isSaved.value) toForget.value = open.value.saved?.id ?? ''
  keepText()
  open.value = undefined
  isSaved.value = false
}
function forget() {
  forgetRefusedDogEar(toForget.value)
  toForget.value = ''
}
useBackCloses(() => open.value !== undefined, close)
useCloseWarning(() => open.value !== undefined && isDirty())

const HIGHLIGHT_MS = 6000
/** Long enough to see the corner roll up. */
const CLOSE_MS = 750
let closing = 0
let fading = 0
onBeforeUnmount(() => {
  keepText()
  clearTimeout(closing)
  clearTimeout(fading)
  narrowScreen?.removeEventListener('change', onResize)
  watcher?.disconnect()
})

async function save() {
  const current = open.value
  if (!current || isSaved.value) return
  const { saved } = current
  // What the form does not show stays, and what she emptied does not.
  const inForm = new Set(['text', 'characterName', 'page'])
  const others = Object.fromEntries(Object.entries(saved ?? {}).filter(([name]) => !inForm.has(name)))
  const written = toDogEar(draft.value, saved?.id ?? createId(), saved?.addedAt ?? Date.now())
  const dogEar: DogEar = { ...others, ...written }
  try {
    await saveDogEar(dogEar, current.isRefused ? undefined : saved)
  } catch (problem) {
    toast.show(errorText(problem))
    return
  }
  dropDogEar(uid, saved?.id ?? '')
  isSaved.value = true
  // A corrected name follows their quotes and the other texts about them.
  if (saved?.kind === 'character' && saved.bookId === dogEar.bookId) {
    const others = dogEars.value.filter(({ id }) => id !== saved.id)
    const change = { bookId: saved.bookId, from: saved.characterName ?? '', to: dogEar.characterName ?? '' }
    for (const { before, after } of renamed(others, change)) {
      void saveDogEar(after, before).catch((problem: unknown) => toast.show(errorText(problem)))
    }
  }
  closing = window.setTimeout(() => {
    // She can have gone back and opened another one in the meantime.
    if (open.value === current) close()
    if (saved) {
      toast.show(texts.updated)
      return
    }
    const inBook = dogEars.value.filter(({ bookId }) => bookId === dogEar.bookId).length
    toast.show(texts.folded(inBook, titles.value.get(dogEar.bookId) ?? ''))
    // So that it can be seen, whatever she was looking at.
    query.value = ''
    const isElsewhere = book.value !== '' && book.value !== dogEar.bookId
    const wasFavorites = tab.value === 'favorites'
    afterForm(() => {
      if (wasFavorites) showTab('all')
      else if (isElsewhere) book.value = ''
    })
    if (!booksInYear(books.value, year.value).some(({ id }) => id === dogEar.bookId)) year.value = 'all'
    newId.value = dogEar.id
    clearTimeout(fading)
    fading = window.setTimeout(() => (newId.value = ''), HIGHLIGHT_MS)
  }, CLOSE_MS)
}

/** What the server refused is opened again, so nothing she wrote is lost. Each one once while she is on the page. */
const offered = new Set<DogEar>()
watch(
  () => [open.value === undefined && toForget.value === '', refusedDogEars.value] as const,
  ([isFree, list]) => {
    const refused = list.find((one) => !offered.has(one))
    if (!isFree || !refused) return
    offered.add(refused)
    open.value = { saved: refused, isRefused: true }
    draft.value = draftOf(refused)
  },
  { immediate: true },
)

const toRemove = shallowRef<DogEar>()
/** When there is more about the same person, she is told that the person stays. */
const question = computed(() => {
  const gone = toRemove.value
  if (gone && !titles.value.has(gone.bookId)) return { ...texts.confirm, message: texts.orphans.question }
  if (gone?.kind !== 'character') return texts.confirm
  const isThere = dogEars.value.some(
    (one) =>
      one.id !== gone.id &&
      one.bookId === gone.bookId &&
      sameName(one.characterName ?? '') === sameName(gone.characterName ?? ''),
  )
  return isThere ? texts.confirm.person(gone.characterName ?? '') : texts.confirm
})
async function remove() {
  const gone = toRemove.value
  toRemove.value = undefined
  if (!gone) return
  try {
    // Without its book it cannot be saved again, so there is nothing to offer afterwards.
    const isOrphan = !titles.value.has(gone.bookId)
    await deleteDogEar(gone.id)
    dropDogEar(uid, gone.id)
    toast.show(texts.deleted, {
      seconds: SECONDS_AFTER_DELETING,
      ...(!isOrphan && {
        undo: () => void saveDogEar(gone).catch((problem: unknown) => toast.show(errorText(problem))),
      }),
    })
  } catch (problem) {
    toast.show(errorText(problem))
  }
}

async function toggleFavorite(dogEar: DogEar) {
  try {
    await saveDogEar({ ...dogEar, isFavorite: !dogEar.isFavorite }, dogEar)
  } catch (problem) {
    toast.show(errorText(problem))
  }
}
</script>

<template>
  <PageLayout :title="texts.title" has-shelf is-title-hidden :has-dialog="open !== undefined">
    <div class="dog-ears">
      <template v-if="loaded">
        <EmptyState v-if="books.length === 0" :title="texts.empty.title" :message="texts.empty.noBooks" />
        <template v-else>
          <div ref="bar" class="bar">
            <div class="tabs" role="group" :aria-label="texts.tabs.label">
              <AppChip :label="texts.tabs.all" :selected="tab === 'all'" @click="showTab('all')" />
              <AppChip :label="texts.tabs.favorites" :selected="tab === 'favorites'" @click="showTab('favorites')" />
            </div>
            <AppButton class="fold" variant="primary" @click="fold">{{ texts.fold }}</AppButton>
          </div>
          <FavoriteQuotes
            v-if="tab === 'favorites'"
            :books="books"
            :dog-ears="dogEars"
            @edit="edit"
            @remove="toRemove = $event"
            @toggle-favorite="toggleFavorite"
            @open-book="openBook"
          />
          <EmptyState v-else-if="dogEars.length === 0" :title="texts.empty.title" :message="texts.empty.message" />
          <DogEarCollection
            v-else
            v-model:book="book"
            v-model:year="year"
            v-model:query="query"
            :books="books"
            :dog-ears="dogEars"
            :new-id="newId"
            :draw="draw"
            :narrow="narrow"
            @edit="edit"
            @remove="toRemove = $event"
            @toggle-favorite="toggleFavorite"
            @open-book="openBook"
          >
            <template #strip="slot">
              <BookStrip v-model="book" class="strip" :books="slot.books" />
            </template>
            <template #large="slot">
              <LargeQuote
                :dog-ear="slot.dogEar"
                :book="slot.book"
                :has-others="slot.hasOthers"
                @edit="edit(slot.dogEar)"
                @remove="toRemove = slot.dogEar"
                @toggle-favorite="toggleFavorite(slot.dogEar)"
                @open-book="openBook(slot.dogEar.bookId)"
                @another="slot.another"
              />
            </template>
            <template #people="slot">
              <CharacterGallery
                :people="slot.people"
                :titles="slot.titles"
                @edit="edit"
                @remove="toRemove = $event"
                @open-book="openBook"
              />
            </template>
          </DogEarCollection>
          <FloatingFold v-if="isBarGone && tab === 'all' && !open" @click="fold" />
        </template>
        <OrphanDogEars :dog-ears="orphans" @remove="toRemove = $event" />
      </template>
    </div>

    <AppDialog
      v-if="open"
      :title="open.saved ? texts.form.edit : texts.form.add"
      :is-unsaved="() => !isSaved && isDirty()"
      @close="close"
    >
      <DogEarForm
        v-model="draft"
        :books="choices"
        :saved="dogEars"
        :saved-kind="open.saved?.kind"
        :is-saved="isSaved"
        @save="save"
      />
    </AppDialog>
    <ConfirmDialog
      v-if="toRemove"
      :title="question.title"
      :message="question.message"
      :cancel-label="texts.confirm.keep"
      :confirm-label="texts.confirm.delete"
      prominent="cancel"
      @cancel="toRemove = undefined"
      @confirm="remove"
    />
    <ConfirmDialog
      v-if="toForget"
      :title="texts.refused.title"
      :message="texts.refused.message"
      :cancel-label="texts.confirm.keep"
      :confirm-label="texts.confirm.delete"
      prominent="cancel"
      @cancel="toForget = ''"
      @confirm="forget"
    />
  </PageLayout>
</template>

<style scoped>
.bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-12);
  margin-bottom: var(--space-18);
}

.tabs {
  display: flex;
  gap: var(--space-8);
}

.strip {
  margin-bottom: var(--space-18);
}

/* Room below the last card for the floating button. */
.dog-ears {
  padding-bottom: 80px;
}

@media (max-width: 480px) {
  .fold {
    width: 100%;
  }
}
</style>
