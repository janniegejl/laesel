<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useShelfFilter } from '../../composables/useShelfFilter'
import { useBookView } from '../../composables/useBookView'
import { useBackCloses } from '../../composables/useBackCloses'
import { useBookDeletion } from '../../composables/useBookDeletion'
import { useBookForm } from '../../composables/useBookForm'
import { useChosenYear } from '../../composables/useChosenYear'
import { useCloseWarning } from '../../composables/useCloseWarning'
import { useKeptDrafts, type KeptDraft } from '../../composables/useKeptDrafts'
import { useShelfRainbow, useSortOrder } from '../../composables/useSortOrder'
import { SECONDS_AFTER_DELETING, useToast } from '../../composables/useToast'
import { useAuth } from '../../data/auth'
import { useLibrary } from '../../data/library'
import { isFeatureOn } from '../../data/environment'
import { running } from '../../data/running'
import { toDateText } from '../../logic/dates'
import { afterSaving, chooseYear, leadOf, shelfView, START } from '../../logic/shelfView'
import { readAgain } from '../../logic/reread'
import { bookIcons, type BookIcon, type BookText } from '../../logic/bookIcons'
import { sortBooks } from '../../logic/shelf'
import { companionsOf } from '../../logic/companions'
import type { Book, StoredBook } from '../../logic/types'
import { DOG_EARS, HOME } from '../../logic/signInPath'
import { bookForm as formTexts, genreNames } from '../../texts/bookForm'
import { bookshelf as texts } from '../../texts/bookshelf'
import { errorText } from '../../texts/errorText'
import AppButton from '../atoms/AppButton.vue'
import AppIcon from '../atoms/AppIcon.vue'
import IconButton from '../atoms/IconButton.vue'
import ConfirmDialog from '../molecules/ConfirmDialog.vue'
import EmptyState from '../molecules/EmptyState.vue'
import OtherChoices from '../molecules/OtherChoices.vue'
import SearchAndSort from '../molecules/SearchAndSort.vue'
import SortMenu from '../molecules/SortMenu.vue'
import YearPicker from '../molecules/YearPicker.vue'
import AppDialog from '../organisms/AppDialog.vue'
import BookForm from '../organisms/BookForm.vue'
import BookShelf from '../organisms/BookShelf.vue'
import BookView from '../organisms/BookView.vue'
import SleepingDonkey from '../molecules/SleepingDonkey.vue'
import CompanionList from '../organisms/CompanionList.vue'
import CurrentlyReading from '../organisms/CurrentlyReading.vue'
import HighFive from '../organisms/HighFive.vue'
import SpineShelf from '../organisms/SpineShelf.vue'
import YearStacks from '../organisms/YearStacks.vue'
import PageLayout from '../templates/PageLayout.vue'

// App.vue makes a new page for each user, so this one belongs to one user from beginning to end.
const { user } = useAuth()
const uid = user.value?.uid ?? ''
const { books, dogEars, loaded, error, updateBook } = useLibrary()
const toast = useToast()
const router = useRouter()
const findBook = (id?: string) => books.value.find((book) => book.id === id)

/** The page can be open for days. */
const today = ref('')
const lookAtClock = () => {
  today.value = toDateText(new Date())
}
lookAtClock()
onMounted(() => document.addEventListener('visibilitychange', lookAtClock))
onBeforeUnmount(() => document.removeEventListener('visibilitychange', lookAtClock))

/** The year follows her to Bogholderi and Æselører. */
const chosenYear = useChosenYear()
const choice = ref({ ...START, year: chosenYear.value })
watch(
  () => choice.value.year,
  (chosen) => (chosenYear.value = chosen),
)
const order = useSortOrder()
const { filter, matching, title: filterTitle, others, show, choose, showAll, back } = useShelfFilter()
const filtered = computed(() => sortBooks(matching.value, order.value))
/** Dog-ears are only shown where their page is. */
const companions = computed(() => companionsOf(books.value))
const companionsFor = (id: string) => companions.value.get(id) ?? []
const icons = computed(() => {
  const ears = isFeatureOn('dogEars') ? dogEars.value : []
  return new Map(books.value.map((book) => [book.id, bookIcons(book, ears, companions.value.has(book.id))]))
})
/** The one that gets a high five when it is saved. */
let finishing: string | undefined
const celebrated = ref<Book>()
/** A book she chose as a companion may have said no to this one before. Her newest choice counts. */
function saveBook(changes: Partial<StoredBook>, chosen: readonly string[]) {
  const id = openForm.value?.bookId ?? openForm.value?.newId
  const isFinishing = changes.status === 'read' && findBook(id)?.status === 'reading'
  finishing = isFinishing ? id : undefined
  void save(changes)
  for (const other of books.value) {
    const refused = other.excludedCompanionIds
    if (!id || !chosen.includes(other.id) || !refused?.includes(id)) continue
    const left = refused.filter((one) => one !== id)
    updateBook(other.id, { excludedCompanionIds: left.length > 0 ? left : undefined }).catch((problem: unknown) =>
      toast.show(errorText(problem)),
    )
  }
}
/** A text is read in a small window of its own, and dog-ears on their page. */
const reading = ref<{ id: string; kind: BookText }>()
const readingBook = computed(() => findBook(reading.value?.id))
function showIcon(id: string, kind: BookIcon['kind']) {
  if (kind === 'back') bookView.show(id, 'back')
  else if (kind === 'summary' || kind === 'review' || kind === 'companionNotes') reading.value = { id, kind }
  else void router.push({ path: DOG_EARS, query: { book: id } })
}
function showCompanion(id: string) {
  reading.value = undefined
  bookView.show(id)
}
const bookView = useBookView()
const viewedBook = bookView.book
const openBook = (id: string) => bookView.show(id)
const isAtSummary = ref(false)
const isFinishing = ref(false)
function finishReading(id: string) {
  edit(id)
  isFinishing.value = true
}
async function changeBook(id: string, changes: Partial<StoredBook>) {
  if (Object.keys(changes).length === 0) return
  try {
    await updateBook(id, changes)
  } catch (problem) {
    toast.show(errorText(problem))
  }
}
function writeSummary(id: string) {
  edit(id)
  isAtSummary.value = true
}
const isAskingToDelete = ref(false)
const viewedEars = computed(() => dogEars.value.filter(({ bookId }) => bookId === viewedBook.value?.id).length)
/** The logo leads to the whole shelf as it was first. */
function restart() {
  choice.value = { ...START }
  if (filter.value) void showAll()
}
const isRainbow = useShelfRainbow()
const view = computed(() =>
  shelfView(books.value, choice.value, { order: order.value, today: today.value, genreNames }),
)
/** A book that gets a high five only comes up here when it is done. */
const spines = computed(() => view.value.spines.filter(({ id }) => id !== celebrated.value?.id))
const year = computed({
  get: () => view.value.year,
  set: (chosen) => (choice.value = chooseYear(books.value, chosen)),
})
const lead = computed(() => {
  return texts.leadOf(leadOf(books.value, view.value.year, today.value))
})
const readTitle = computed(() => {
  const { year: shown, years, isSearching } = view.value
  return shown === 'all' || isSearching || years.length < 2 ? texts.status.read : texts.readIn(shown)
})
/** A book that cannot be shown is still there, so then the shelf is not empty. */
const hasNoBooks = computed(
  () => books.value.length === 0 && !error.value?.some((problem) => problem.kind === 'unreadable'),
)

const form = useTemplateRef('form')
const { drafts, keep, drop, offer, take, letGo, withdrawOffers } = useKeptDrafts()
const { openForm, open, close, save, leave, keepOpenDraft } = useBookForm({
  uid,
  form,
  show: toast.show,
  keep,
  offer: offerBack,
  onSaved: async (book) => {
    // Back to the shelf, where she can see it arrive. The view of the book would lie over it.
    if (book.id === finishing) bookView.close()
    if (book.id === finishing && isFeatureOn('highFive')) celebrated.value = book
    withdrawOffers(uid, book.id)
    choice.value = afterSaving(choice.value, book)
    await nextTick()
    // The form was opened by Fortryd, which is gone.
    if (document.activeElement === document.body) await focusBook(book.id)
  },
})
const openedBook = computed(() => findBook(openForm.value?.bookId))
const dogEarCount = computed(() => dogEars.value.filter(({ bookId }) => bookId === openForm.value?.bookId).length)
function edit(bookId?: string) {
  isAtSummary.value = false
  isFinishing.value = false
  lookAtClock()
  open({ bookId })
}
useBackCloses(
  () => openForm.value !== undefined,
  () => form.value?.cancel(),
)
useCloseWarning(() => form.value?.readDraft().isDirty ?? false)

/** Fortryd opens the form again, also when it is pressed on another page. */
function takeBack(draft: KeptDraft) {
  take(draft)
  if (router.currentRoute.value.path !== HOME) void router.push(HOME)
}
function offerBack(draft: KeptDraft) {
  const message = formTexts.messages.unsaved(draft.draft.values.title)
  const onWithdrawn = toast.show(message, {
    undo: () => takeBack(draft),
    whenGone: () => letGo(draft),
    comesBack: true,
  })
  offer(draft, { onWithdrawn })
}
const canOpen = ({ bookId }: KeptDraft) => bookId === undefined || loaded.value || findBook(bookId) !== undefined
/** The form must know the stored book from the beginning, so it waits for it. Nothing can be saved during a deletion. */
const nextDraft = computed(() =>
  running.value === 'deletion' ? undefined : drafts.value.find((kept) => kept.uid === uid && canOpen(kept)),
)
watch(
  nextDraft,
  (kept) => {
    if (!kept) return
    drop(kept)
    // How the form before was opened says nothing about this one: it must not make this book read.
    isFinishing.value = false
    isAtSummary.value = false
    open(kept)
  },
  // After the form is drawn: with two that wait, the first must be open before it can be left for the second.
  { immediate: true, flush: 'post' },
)
onBeforeUnmount(() => {
  // Signed out in another tab, the sign-in page tells her. Otherwise she has left this page, and is told here.
  const kept = keepOpenDraft()
  if (kept && user.value?.uid === uid) {
    toast.show(formTexts.messages.unsaved(kept.draft.values.title), { undo: () => void router.push(HOME) })
  }
})

const { remove } = useBookDeletion({
  show: (message, options) => toast.show(message, { ...options, ...(options && { seconds: SECONDS_AFTER_DELETING }) }),
})
const page = useTemplateRef('page')
/** The keyboard was on Fortryd, which is gone. A book that the filter hides cannot get it. */
async function focusBook(id: string) {
  await nextTick()
  const cover = page.value?.querySelector<HTMLElement>(`[data-book="${CSS.escape(id)}"]`)
  ;(cover ?? document.getElementById('page-title'))?.focus()
}
async function readOpenedAgain(book = openedBook.value) {
  if (!book) return
  const { changes, before } = readAgain(book, today.value)
  try {
    await updateBook(book.id, changes)
    close()
    toast.show(formTexts.readingAgain(book.title), {
      undo: () => void updateBook(book.id, before).catch((problem: unknown) => toast.show(errorText(problem))),
    })
  } catch (problem) {
    toast.show(errorText(problem))
  }
}

/** She was adding a book that is on the shelf already, and goes on with that one instead. */
async function goOnWith(id: string, how: 'readAgain' | 'show' | 'begin') {
  const book = findBook(id)
  if (!book) return
  // The view lies behind the form. Taking the form's mark out of the address leaves the form, as the back button does.
  if (how === 'show') await router.replace({ query: { ...router.currentRoute.value.query, view: id, form: undefined } })
  else if (how === 'readAgain') await readOpenedAgain(book)
  else {
    close()
    try {
      await updateBook(id, { status: 'reading', started: today.value })
    } catch (problem) {
      toast.show(errorText(problem))
    }
  }
}

async function removeViewed() {
  const book = viewedBook.value
  isAskingToDelete.value = false
  if (!book) return
  await remove(book, viewedEars.value, {
    onHidden: bookView.close,
    onRestored: () => void focusBook(book.id),
    onGone: () => withdrawOffers(uid, book.id),
  })
}

async function removeOpened() {
  const { value: book } = openedBook
  if (!book) return
  const { isDirty = false, draft } = form.value?.readDraft() ?? {}
  // What she had written before she deleted the book comes back with it, and goes with it.
  const written = isDirty && draft ? { uid, bookId: book.id, newId: undefined, draft } : undefined
  await remove(book, dogEarCount.value, {
    onHidden: () => {
      close()
      // The view of the book lies behind the form, and would come back with Fortryd.
      bookView.close()
      if (written) offer(written, { isBookDeleted: true })
    },
    onRestored: () => {
      if (written) take(written)
      else void focusBook(book.id)
    },
    onGone: () => {
      if (written) letGo(written)
      withdrawOffers(uid, book.id)
    },
  })
}

async function toggleFavorite(id: string) {
  try {
    await updateBook(id, { isFavorite: !findBook(id)?.isFavorite })
  } catch (problem) {
    toast.show(errorText(problem))
  }
}
</script>

<template>
  <PageLayout
    :title="texts.menu.bookshelf"
    is-title-hidden
    :lead="lead"
    :has-dialog="openForm !== undefined || viewedBook !== undefined || reading !== undefined"
    @restart="restart"
  >
    <template #shelf>
      <!-- An empty shelf says that the first book is missing, which nobody knows before the books are here. -->
      <div v-if="loaded || books.length > 0" class="shelf-row">
        <SpineShelf class="spines" :books="spines" :year="view.year" :is-rainbow="isRainbow" @open="openBook" />
        <YearStacks :stacks="view.stacks" :is-rainbow="isRainbow" @choose="year = $event" />
      </div>
      <div v-else class="shelf-place" />
    </template>

    <div ref="page" class="my-bookshelf">
      <p v-if="!loaded && hasNoBooks" class="loading" role="status">{{ texts.loading }}</p>
      <EmptyState
        v-else-if="hasNoBooks"
        :title="texts.empty.title"
        :message="texts.empty.message"
        :hint="texts.empty.otherUser"
      >
        <template #art><SleepingDonkey /></template>
        <AppButton variant="primary" @click="edit()">{{ texts.empty.add }}</AppButton>
      </EmptyState>
      <div v-else-if="filter">
        <div class="above">
          <IconButton :label="texts.filtered.back" @click="back"><AppIcon name="back" /></IconButton>
          <AppButton variant="ghost" @click="showAll">{{ texts.filtered.all }}</AppButton>
        </div>
        <EmptyState v-if="filtered.length === 0" :message="texts.noMatches" />
        <BookShelf
          :title="filterTitle"
          :books="filtered"
          :icons="icons"
          :hide-club-ribbon="filter.by === 'club'"
          @show-icon="showIcon"
          @open="openBook"
          @toggle-favorite="toggleFavorite"
          @show-author="show('author', $event)"
          @show-club="show('club', '')"
        >
          <template v-if="filtered.length > 1" #actions><SortMenu v-model="order" /></template>
          <OtherChoices :choices="others" :current="filter.value" @choose="choose" />
        </BookShelf>
      </div>
      <template v-else>
        <SearchAndSort v-model:status="choice.status" v-model:query="choice.query" :counts="view.counts">
          <AppButton v-if="loaded" class="add" variant="primary" @click="edit()">{{ texts.add }}</AppButton>
        </SearchAndSort>
        <EmptyState v-if="view.isEmpty" :message="texts.noMatches" />
        <CurrentlyReading
          :books="view.reading"
          @open="openBook"
          @toggle-favorite="toggleFavorite"
          @show-author="show('author', $event)"
          @show-club="show('club', '')"
        />
        <BookShelf
          :title="readTitle"
          :books="view.read"
          :icons="icons"
          :group-by-year="order === 'date'"
          :arriving="celebrated?.id"
          @show-icon="showIcon"
          @open="openBook"
          @toggle-favorite="toggleFavorite"
          @show-author="show('author', $event)"
          @show-club="show('club', '')"
        >
          <template v-if="view.read.length > 1" #actions
            ><SortMenu v-model="order" v-model:rainbow="isRainbow"
          /></template>
          <YearPicker v-if="!view.isSearching" v-model="year" :years="view.years" />
        </BookShelf>
        <BookShelf
          :title="texts.status.want"
          :books="view.want"
          :icons="icons"
          @show-icon="showIcon"
          @open="openBook"
          @toggle-favorite="toggleFavorite"
          @show-author="show('author', $event)"
          @show-club="show('club', '')"
        />
      </template>
    </div>

    <!-- Outside everything that depends on the books: they can go away while she is writing. -->
    <AppDialog
      v-if="openForm"
      :key="openForm.key"
      :title="openForm.bookId === undefined ? formTexts.add : formTexts.edit"
      :is-unsaved="() => form?.readDraft().isDirty ?? false"
      @close="form?.cancel()"
    >
      <template #actions>
        <AppButton variant="primary" type="submit" form="book-form">{{ formTexts.save }}</AppButton>
      </template>
      <BookForm
        id="book-form"
        ref="form"
        :book="openedBook"
        :draft="openForm.draft"
        :today="today"
        :dog-ear-count="dogEarCount"
        :books="books"
        :starts-at-summary="isAtSummary"
        :starts-finished="isFinishing"
        @save="saveBook"
        @remove="removeOpened"
        @use-existing="goOnWith"
        @cancel="leave"
      />
    </AppDialog>
    <!-- Out of the way while the form is open, and back when it is closed. -->
    <AppDialog
      v-if="viewedBook && !openForm"
      :key="viewedBook.id"
      :title="texts.view.title(viewedBook.title)"
      is-title-hidden
      is-wide
      @close="bookView.close"
    >
      <template #actions>
        <IconButton :label="texts.view.edit" @click="edit(viewedBook.id)"><AppIcon name="edit" /></IconButton>
        <IconButton :label="formTexts.delete.button" @click="isAskingToDelete = true">
          <AppIcon name="delete" />
        </IconButton>
      </template>
      <BookView
        :book="viewedBook"
        :icons="icons.get(viewedBook.id) ?? []"
        :is-turned="bookView.isTurned.value"
        @toggle-favorite="toggleFavorite(viewedBook.id)"
        @show-club="show('club', '')"
        @show-author="show('author', $event)"
        @show-icon="showIcon(viewedBook.id, $event)"
        @write-summary="writeSummary(viewedBook.id)"
        @read-again="readOpenedAgain(viewedBook)"
        @change="changeBook(viewedBook.id, $event)"
        @finish="finishReading(viewedBook.id)"
        @show-everything="edit(viewedBook.id)"
      >
        <CompanionList :books="companionsFor(viewedBook.id)" @show="bookView.show" />
      </BookView>
      <ConfirmDialog
        v-if="isAskingToDelete"
        :title="formTexts.delete.question(viewedBook.title)"
        :message="formTexts.delete.consequence(viewedEars)"
        :confirm-label="formTexts.delete.confirm"
        :cancel-label="formTexts.delete.keep"
        @confirm="removeViewed"
        @cancel="isAskingToDelete = false"
      />
    </AppDialog>
    <AppDialog v-if="reading && readingBook" :title="texts.icons[reading.kind]" @close="reading = undefined">
      <h3>{{ readingBook.title }}</h3>
      <p class="written">{{ readingBook[reading.kind] }}</p>
      <CompanionList
        v-if="reading.kind === 'companionNotes'"
        :books="companionsFor(readingBook.id)"
        @show="showCompanion"
      />
    </AppDialog>
    <HighFive v-if="celebrated" :key="celebrated.id" :book="celebrated" @done="celebrated = undefined" />
  </PageLayout>
</template>

<style scoped>
.my-bookshelf {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-36);
}

/* As high as the shelf that comes. */
.written {
  white-space: pre-line;
  overflow-wrap: anywhere;
}

.above {
  display: flex;
  align-items: center;
  gap: var(--space-12);
  margin-bottom: var(--space-12);
}

.shelf-row {
  display: flex;
  align-items: flex-end;
  gap: var(--space-24);
}

.spines {
  flex: 1;
  min-width: 0;
}

.shelf-place {
  height: 230px;
}

.loading {
  margin: 0;
  color: var(--muted);
}

.add {
  white-space: nowrap;
}
</style>
