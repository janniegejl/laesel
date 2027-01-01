<script setup lang="ts">
import { MOTIONS, play } from '../../design/motion'
import { computed, ref, useTemplateRef } from 'vue'
import { SECONDS_AFTER_DELETING, useToast } from '../../composables/useToast'
import { OWN_COLOR_START } from '../../design/bookColors'
import { ICONS, type IconName } from '../../design/icons'
import type { BookDraft } from '../../logic/bookForm'
import { EMPTY_DRAFT } from '../../logic/dogEars'
import type { SortOrder } from '../../logic/shelf'
import type { DogEar, StoredBook } from '../../logic/types'
import type { Reading } from '../../logic/years'
import { bookForm } from '../../texts/bookForm'
import { bookshelf } from '../../texts/bookshelf'
import { gallery as texts } from '../../texts/gallery'
import AppButton from '../atoms/AppButton.vue'
import ProviderButton from '../atoms/ProviderButton.vue'
import AppChip from '../atoms/AppChip.vue'
import AppIcon from '../atoms/AppIcon.vue'
import SleepingDonkey from '../molecules/SleepingDonkey.vue'
import AskDetails from '../molecules/AskDetails.vue'
import FormSection from '../molecules/FormSection.vue'
import IconChoice from '../molecules/IconChoice.vue'
import PageStepper from '../molecules/PageStepper.vue'
import RatingRow from '../molecules/RatingRow.vue'
import ToggleSwitch from '../atoms/ToggleSwitch.vue'
import PhotoPicker from '../molecules/PhotoPicker.vue'
import WavingDonkey from '../molecules/WavingDonkey.vue'
import PromptFold from '../molecules/PromptFold.vue'
import PromptPage from '../molecules/PromptPage.vue'
import ConversationPrompts from '../organisms/ConversationPrompts.vue'
import CornerRibbon from '../atoms/CornerRibbon.vue'
import IconButton from '../atoms/IconButton.vue'
import OptionToggle from '../atoms/OptionToggle.vue'
import PageTitle from '../atoms/PageTitle.vue'
import RoundButton from '../atoms/RoundButton.vue'
import SelectField from '../atoms/SelectField.vue'
import StarRating from '../atoms/StarRating.vue'
import TextField from '../atoms/TextField.vue'
import AppToast from '../molecules/AppToast.vue'
import BookCover from '../molecules/BookCover.vue'
import BookSpine from '../molecules/BookSpine.vue'
import BookIcons from '../molecules/BookIcons.vue'
import ColumnChart from '../molecules/ColumnChart.vue'
import OtherChoices from '../molecules/OtherChoices.vue'
import ConfirmDialog from '../molecules/ConfirmDialog.vue'
import DogEarCard from '../molecules/DogEarCard.vue'
import FloatingFold from '../molecules/FloatingFold.vue'
import EmptyState from '../molecules/EmptyState.vue'
import MiniCover from '../molecules/MiniCover.vue'
import PaperList from '../molecules/PaperList.vue'
import SearchField from '../atoms/SearchField.vue'
import RingChart from '../molecules/RingChart.vue'
import SearchAndSort from '../molecules/SearchAndSort.vue'
import SortMenu from '../molecules/SortMenu.vue'
import YearPicker from '../molecules/YearPicker.vue'
import AppDialog from '../organisms/AppDialog.vue'
import BookForm from '../organisms/BookForm.vue'
import BookStrip from '../organisms/BookStrip.vue'
import BookShelf from '../organisms/BookShelf.vue'
import FavoriteQuotes from '../organisms/FavoriteQuotes.vue'
import DogEarCollection from '../organisms/DogEarCollection.vue'
import DogEarForm from '../organisms/DogEarForm.vue'
import CharacterGallery from '../organisms/CharacterGallery.vue'
import BookView from '../organisms/BookView.vue'
import HighFive from '../organisms/HighFive.vue'
import CompanionList from '../organisms/CompanionList.vue'
import OrphanDogEars from '../organisms/OrphanDogEars.vue'
import CurrentlyReading from '../organisms/CurrentlyReading.vue'
import GoalCard from '../molecules/GoalCard.vue'
import LargeQuote from '../organisms/LargeQuote.vue'
import SpineShelf from '../organisms/SpineShelf.vue'
import YearStacks from '../organisms/YearStacks.vue'
import TopMenu from '../organisms/TopMenu.vue'

const THEMES = ['light', 'dark'] as const
const TODAY = '2026-12-30'
const iconNames = Object.keys(ICONS) as IconName[]

// Shared by the two themes, so a change can be seen in both at once.
const favorite = ref(true)
const photo = ref('')
const isAskingDetails = ref(false)
const format = ref('paper')
const page = ref('112')
const formats = [
  { value: 'paper', label: bookForm.format.paper, icon: 'paper' },
  { value: 'ebook', label: bookForm.format.ebook, icon: 'ebook' },
  { value: 'audio', label: bookForm.audiobook, icon: 'audiobook' },
] as const
const filter = ref('read')
const title = ref<string>(texts.textField.titleValue)
const review = ref<string>(texts.textField.reviewValue)
const pages = ref('320')
const password = ref('')
const started = ref('2026-03-14')
const finished = ref('2026-03-01')
const status = ref('reading')
const noStatus = ref('')
const audiobook = ref(false)
const bookClub = ref(false)
const pill = ref(true)
const stars = ref(3)
const exampleCounts = texts.bookAuthors.map((name, at) => ({ name, count: at + 1 }))
const dogEarDraft = ref({ ...EMPTY_DRAFT })
const dogEarSearch = ref('')
const dogEarBook = ref('')
const exampleBooks: StoredBook[] = [{ id: 'example', title: texts.bookTitles.short, status: 'read' }]
const isCelebrating = ref(false)
const viewedExample: StoredBook = {
  id: 'viewed',
  title: texts.bookTitles.short,
  author: texts.bookAuthors[0],
  status: 'read',
  finished: '2026-02-01',
  rating: 4,
}
const exampleQuote: DogEar = {
  id: 'example',
  bookId: 'example',
  kind: 'quote',
  text: texts.dogEar.text,
  isFavorite: true,
}
const examplePeople = [{ bookId: 'example', name: texts.bookAuthors[0], notes: [], quotes: 1 }]
const longText = ref<string>(texts.long.word)
const longChoice = ref('long')

const { bookTitles: titles, bookAuthors: authors } = texts
const [author] = authors
const book = (changes: Pick<Reading, 'id' | 'title'> & Partial<Reading>): Reading => ({
  status: 'read',
  author,
  pages: 320,
  finished: '2026-03-14',
  rereadNumber: 0,
  ...changes,
})

/** The ids of the books with a heart, so it can be given and taken here too. */
const hearts = ref(['favorite', 'slim'])
function toggleHeart(id: string) {
  hearts.value = hearts.value.includes(id) ? hearts.value.filter((other) => other !== id) : [...hearts.value, id]
}
const withHearts = (books: readonly Reading[]) =>
  books.map((item) => ({ ...item, isFavorite: hearts.value.includes(item.id) }))

const books = computed(() =>
  withHearts([
    book({ id: 'favorite', title: titles.favorite, rating: 5, motif: 'sprout' }),
    book({ id: 'short', title: titles.short, rating: 3, isAudiobook: true, motif: 'waves' }),
    book({ id: 'short', title: titles.short, rating: 3, isAudiobook: true, motif: 'waves', rereadNumber: 1 }),
    book({ id: 'slim', title: titles.slim, genre: 'shortStory', motif: 'sun' }),
    book({ id: 'club', title: titles.club, isBookClub: true, motif: 'rainbow' }),
    book({ id: 'reading', title: titles.many(1), status: 'reading', motif: 'mountains' }),
    book({ id: 'both', title: titles.many(2), status: 'reading', isBookClub: true, motif: 'dots' }),
    book({ id: 'long', title: titles.long, rating: 4, motif: 'door' }),
    book({ id: 'unbroken', title: titles.unbroken, author: texts.long.word, rating: 1 }),
    book({ id: 'withoutAuthor', title: titles.withoutAuthor, author: '' }),
    book({ id: 'withoutPages', title: titles.withoutPages, pages: 0 }),
    book({ id: 'emoji', title: titles.emoji }),
    book({ id: 'moon', title: titles.motif.moon, motif: 'moon' }),
    book({ id: 'house', title: titles.motif.house, motif: 'house' }),
    book({ id: 'none', title: titles.motif.none, motif: 'none', status: 'want' }),
  ]),
)
/** From two years, newest first, and one without a date. */
const severalYears = computed(() =>
  ['2026-03-14', '2026-01-02', '2025-08-20', '2025', ''].flatMap((finished, index) => {
    const item = books.value[index]
    return item ? { ...item, finished } : []
  }),
)
const current = computed(() =>
  withHearts([
    book({
      id: 'club',
      title: titles.club,
      status: 'reading',
      currentPage: 120,
      isBookClub: true,
      started: '2026-03-01',
    }),
    book({ id: 'withoutPages', title: titles.withoutPages, status: 'reading', pages: 0, started: '2026' }),
    book({ id: 'unbroken', title: texts.long.word, author: texts.long.word, status: 'reading', currentPage: 400 }),
  ]),
)
const manyBooks = Array.from({ length: 300 }, (_, index) =>
  book({
    id: `many-${index}`,
    title: titles.many(300 - index),
    author: authors[index % authors.length],
    pages: 40 + ((index * 97) % 900),
    genre: index % 9 === 0 ? 'shortStory' : 'novel',
    isFavorite: index % 7 === 0,
    rereadNumber: index % 11 === 0 ? 1 : 0,
  }),
)

const menuItems = [
  { label: texts.spineShelf.here, to: '/components' },
  { label: bookshelf.menu.bookshelf, to: '/' },
  { label: texts.spineShelf.account, to: '/account' },
]
const counts = { all: 1204, reading: 2, read: 1199, want: 3 }
const statusFilter = ref<keyof typeof counts>('all')
const query = ref('')
const order = ref<SortOrder>('date')
const years = Array.from({ length: 24 }, (_, index) => 2026 - index)
const year = ref<number | 'all'>(2026)
const suggested = ref('')

const toast = useToast()
const isAsking = ref(false)
function remove() {
  isAsking.value = false
  toast.show(texts.toast.deleted, {
    undo: () => toast.show(texts.toast.restored),
    seconds: SECONDS_AFTER_DELETING,
  })
}

const storedBook = ref<StoredBook>({
  id: 'form',
  title: texts.long.word.slice(0, 500),
  author: texts.long.word.slice(0, 500),
  status: 'reading',
  genre: 'other',
  customGenre: texts.bookForm.customGenre,
  color: OWN_COLOR_START,
  motif: 'house',
  rating: 4,
  isFavorite: true,
  pages: 320,
  currentPage: 120,
  // Only the year, which the date field cannot show itself.
  started: '2026',
  review: texts.bookForm.review,
})
/**
 * The form in the dialog, used as a page does it. The key is new for each opening, so one form never gets the book of
 * another. The book is found by its id each time, so it is as it is stored now.
 */
interface OpenForm {
  key: number
  bookId: string | undefined
  draft?: BookDraft
}
const openForm = ref<OpenForm>()
const formInDialog = useTemplateRef('formInDialog')
let lastKey = 0
function showForm(bookId?: string, draft?: BookDraft) {
  // Fortryd can be pressed while another form is open. That one is left first, so what is written there is kept too.
  formInDialog.value?.cancel()
  lastKey += 1
  openForm.value = { key: lastKey, bookId, ...(draft && { draft }) }
}
function saveForm(changes: Partial<StoredBook>) {
  const isEdit = openForm.value?.bookId !== undefined
  if (isEdit) storedBook.value = { ...storedBook.value, ...changes }
  openForm.value = undefined
  toast.show(isEdit ? bookForm.messages.updated : bookForm.messages.added(changes.title ?? ''))
}
function leaveForm(isDirty: boolean, draft: BookDraft) {
  const bookId = openForm.value?.bookId
  openForm.value = undefined
  if (isDirty) toast.show(bookForm.messages.unsaved('Haven'), { undo: () => showForm(bookId, draft) })
}

const motionNames = Object.keys(MOTIONS) as (keyof typeof MOTIONS)[]
const playSample = (event: MouseEvent, name: keyof typeof MOTIONS) =>
  play((event.currentTarget as HTMLElement).closest('section')?.querySelector('.sample'), name)
</script>

<template>
  <main class="gallery">
    <h1>{{ texts.title }}</h1>
    <p>{{ texts.intro }}</p>

    <div class="themes">
      <div v-for="theme in THEMES" :key="theme" class="theme" :class="theme">
        <h2>{{ texts.themes[theme] }}</h2>

        <section>
          <h3>{{ texts.button.name }}</h3>
          <p>{{ texts.button.about }}</p>
          <div class="row">
            <AppButton variant="primary">{{ texts.button.primary }}</AppButton>
            <AppButton variant="ghost">{{ texts.button.ghost }}</AppButton>
            <AppButton variant="ghost"><AppIcon name="download" />{{ texts.button.withIcon }}</AppButton>
            <AppButton variant="primary" disabled>{{ texts.button.disabled }}</AppButton>
            <AppButton variant="ghost" disabled>{{ texts.button.disabled }}</AppButton>
          </div>
        </section>

        <section>
          <h3>{{ texts.providerButton.name }}</h3>
          <p>{{ texts.providerButton.about }}</p>
          <div class="row">
            <ProviderButton provider="google" />
            <ProviderButton provider="apple" />
          </div>
        </section>

        <section>
          <h3>{{ texts.roundButton.name }}</h3>
          <p>{{ texts.roundButton.about }}</p>
          <div class="row">
            <RoundButton :label="texts.roundButton.back"><AppIcon name="back" /></RoundButton>
            <RoundButton :label="texts.roundButton.close"><AppIcon name="close" /></RoundButton>
            <RoundButton :label="texts.roundButton.previous"><AppIcon name="previous" /></RoundButton>
            <RoundButton :label="texts.roundButton.next"><AppIcon name="next" /></RoundButton>
            <RoundButton :label="texts.roundButton.disabled" disabled><AppIcon name="next" /></RoundButton>
            <RoundButton :label="texts.roundButton.shuffle" variant="plum"><AppIcon name="shuffle" /></RoundButton>
            <RoundButton :label="texts.roundButton.disabled" variant="plum" disabled>
              <AppIcon name="shuffle" />
            </RoundButton>
          </div>
        </section>

        <section>
          <h3>{{ texts.iconButton.name }}</h3>
          <p>{{ texts.iconButton.about }}</p>
          <div class="row">
            <IconButton :label="texts.iconButton.edit"><AppIcon name="edit" /></IconButton>
            <IconButton :label="texts.iconButton.delete"><AppIcon name="delete" /></IconButton>
            <IconButton :label="texts.iconButton.download"><AppIcon name="download" /></IconButton>
            <IconButton :label="texts.iconButton.download" disabled><AppIcon name="download" /></IconButton>
            <IconButton
              :label="texts.iconButton.favorite"
              :tooltip="favorite ? texts.iconButton.removeHeart : texts.iconButton.giveHeart"
              :pressed="favorite"
              @click="favorite = !favorite"
            >
              <AppIcon name="heart" :filled="favorite" :size="24" />
            </IconButton>
          </div>
        </section>

        <section>
          <h3>{{ texts.chip.name }}</h3>
          <p>{{ texts.chip.about }}</p>
          <div class="row">
            <AppChip :label="texts.chip.all" :selected="filter === 'all'" @click="filter = 'all'" />
            <AppChip :label="texts.chip.read" :count="1832" :selected="filter === 'read'" @click="filter = 'read'" />
            <AppChip
              :label="texts.chip.reading"
              :count="0"
              :selected="filter === 'reading'"
              @click="filter = 'reading'"
            />
            <AppChip :label="texts.chip.action">
              <template #icon><AppIcon name="download" /></template>
            </AppChip>
            <AppChip :label="texts.chip.disabled" disabled />
          </div>
        </section>

        <section>
          <h3>{{ texts.textField.name }}</h3>
          <p>{{ texts.textField.about }}</p>
          <div class="fields">
            <TextField v-model="title" :label="texts.textField.title" autocomplete="off" />
            <TextField v-model="pages" :label="texts.textField.pages" type="number" min="0" inputmode="numeric" />
            <TextField v-model="started" :label="texts.textField.started" type="date" />
            <TextField
              v-model="finished"
              :label="texts.textField.finished"
              type="date"
              :error="texts.textField.error"
            />
            <TextField v-model="password" :label="texts.textField.hidden" type="password" autocomplete="off" />
            <TextField v-model="title" :label="texts.textField.disabled" disabled />
            <TextField
              v-model="review"
              class="wide"
              :label="texts.textField.review"
              multiline
              rows="4"
              :placeholder="texts.textField.reviewPlaceholder"
            />
            <TextField
              v-model="review"
              class="wide"
              :label="texts.textField.review"
              multiline
              rows="2"
              :error="texts.textField.reviewError"
            />
          </div>
        </section>

        <section>
          <h3>{{ texts.selectField.name }}</h3>
          <p>{{ texts.selectField.about }}</p>
          <div class="fields">
            <SelectField v-model="status" :label="texts.selectField.status" :options="texts.selectField.options" />
            <SelectField
              v-model="noStatus"
              :label="texts.selectField.status"
              :options="texts.selectField.options"
              :error="texts.selectField.error"
            />
            <SelectField
              v-model="status"
              :label="texts.selectField.disabled"
              :options="texts.selectField.options"
              disabled
            />
          </div>
        </section>

        <section>
          <h3>{{ texts.optionToggle.name }}</h3>
          <p>{{ texts.optionToggle.about }}</p>
          <div class="row">
            <OptionToggle v-model="favorite" :label="texts.optionToggle.favorite">
              <template #icon="{ checked }"><AppIcon name="heart" :filled="checked" /></template>
            </OptionToggle>
            <OptionToggle v-model="audiobook" :label="texts.optionToggle.audiobook">
              <template #icon><AppIcon name="audiobook" /></template>
            </OptionToggle>
            <OptionToggle v-model="bookClub" :label="texts.optionToggle.bookClub">
              <template #icon><AppIcon name="bookClub" /></template>
            </OptionToggle>
            <OptionToggle v-model="audiobook" :label="texts.optionToggle.disabled" disabled>
              <template #icon><AppIcon name="restart" /></template>
            </OptionToggle>
            <OptionToggle v-model="pill" :label="texts.optionToggle.pill" variant="pill">
              <template #icon><AppIcon name="check" /></template>
            </OptionToggle>
          </div>
        </section>

        <section>
          <h3>{{ texts.starRating.name }}</h3>
          <p>{{ texts.starRating.about }}</p>
          <StarRating v-model="stars" :label="texts.starRating.label" />
          <StarRating v-model="stars" :label="texts.starRating.label" readonly />
        </section>

        <section>
          <h3>{{ texts.cornerRibbon.name }}</h3>
          <p>{{ texts.cornerRibbon.about }}</p>
          <div class="row">
            <div class="cover"><CornerRibbon kind="reading" :label="texts.cornerRibbon.reading" /></div>
            <div class="cover"><CornerRibbon kind="club" :label="texts.cornerRibbon.club" /></div>
            <div class="cover"><CornerRibbon kind="both" :label="texts.cornerRibbon.both" /></div>
            <div class="cover">
              <CornerRibbon kind="club" :label="texts.cornerRibbon.club" :action-label="texts.cornerRibbon.showClub" />
            </div>
            <div class="cover">
              <CornerRibbon kind="both" :label="texts.cornerRibbon.both" :action-label="texts.cornerRibbon.showClub" />
            </div>
          </div>
        </section>

        <section>
          <h3>{{ texts.bookkeeping.name }}</h3>
          <p>{{ texts.bookkeeping.about }}</p>
          <GoalCard :year="2026" :read="22" :goal="24" />
          <ColumnChart :columns="exampleCounts" />
          <RingChart :parts="exampleCounts" />
        </section>

        <section>
          <h3>{{ texts.bookIcons.name }}</h3>
          <p>{{ texts.bookIcons.about }}</p>
          <BookIcons
            :title="texts.bookTitles.short"
            :icons="[{ kind: 'summary' }, { kind: 'review' }, { kind: 'quote', count: 3 }]"
          />
          <OtherChoices
            :choices="texts.bookAuthors.map((name) => ({ value: name, label: name }))"
            :current="texts.bookAuthors[0] ?? ''"
          />
        </section>

        <section>
          <h3>{{ texts.bookView.name }}</h3>
          <p>{{ texts.bookView.about }}</p>
          <OrphanDogEars :dog-ears="[exampleQuote]" />
          <BookView :book="viewedExample" :icons="[{ kind: 'review' }]">
            <CompanionList :books="exampleBooks" />
          </BookView>
        </section>
        <section>
          <h3>{{ texts.highFive.name }}</h3>
          <p>{{ texts.highFive.about }}</p>
          <button type="button" @click="isCelebrating = true">{{ texts.highFive.play }}</button>
          <HighFive v-if="isCelebrating" :book="viewedExample" @done="isCelebrating = false" />
        </section>

        <section>
          <h3>{{ texts.dogEar.name }}</h3>
          <p>{{ texts.dogEar.about }}</p>
          <DogEarCard
            :dog-ear="{ id: 'example', bookId: 'example', kind: 'quote', text: texts.dogEar.text, page: 12 }"
            :title="titles.short"
            is-new
          />
          <DogEarForm v-model="dogEarDraft" :books="[]" :saved="[]" />
          <SearchField v-model="dogEarSearch" :label="texts.dogEar.search" :placeholder="texts.dogEar.search"
            ><AppIcon name="search" :size="20"
          /></SearchField>
          <BookStrip v-model="dogEarBook" :books="exampleBooks" />
          <MiniCover :book="exampleBooks[0]!" />
          <LargeQuote :dog-ear="exampleQuote" :book="exampleBooks[0]!" has-others />
          <CharacterGallery :people="examplePeople" :titles="new Map([['example', titles.short]])" />
          <FavoriteQuotes :books="exampleBooks" :dog-ears="[exampleQuote]" />
          <DogEarCollection
            book=""
            year="all"
            query=""
            :books="exampleBooks"
            :dog-ears="[exampleQuote]"
            new-id=""
            draw=""
            :narrow="false"
          />
          <!-- It floats over the page, so it is held in a box of its own here. -->
          <div class="floating"><FloatingFold /></div>
        </section>

        <section>
          <h3>{{ texts.pageTitle.name }}</h3>
          <p>{{ texts.pageTitle.about }}</p>
          <PageTitle :title="texts.pageTitle.plain" :level="2">
            <template #actions>
              <AppButton variant="primary">{{ texts.button.primary }}</AppButton>
            </template>
          </PageTitle>
          <PageTitle :title="texts.pageTitle.withBack" :level="2">
            <template #back>
              <RoundButton :label="texts.roundButton.back"><AppIcon name="back" /></RoundButton>
            </template>
          </PageTitle>
        </section>

        <section>
          <h3>{{ texts.bookCover.name }}</h3>
          <p>{{ texts.bookCover.about }}</p>
          <div class="covers">
            <BookCover
              v-for="item in books"
              :key="`${item.id}-${item.rereadNumber}`"
              :book="item"
              show-reading
              @toggle-favorite="toggleHeart"
            />
          </div>
        </section>

        <section>
          <h3>{{ texts.bookSpine.name }}</h3>
          <p>{{ texts.bookSpine.about }}</p>
          <div class="row spines">
            <BookSpine v-for="item in books" :key="`${item.id}-${item.rereadNumber}`" :book="item" />
          </div>
        </section>

        <section>
          <h3>{{ texts.spineShelf.name }}</h3>
          <p>{{ texts.spineShelf.about }}</p>
          <TopMenu :items="menuItems" :lead="bookshelf.lead.readThisYear(1)">
            <SpineShelf :books="manyBooks" :year="year" />
          </TopMenu>
          <TopMenu :items="menuItems" :lead="bookshelf.lead.readThisYear(1)">
            <YearStacks :stacks="[{ year: 2025, books: manyBooks.slice(0, 40) }]" />
          </TopMenu>
          <p>{{ texts.spineShelf.emptyAbout }}</p>
          <TopMenu :items="menuItems" :lead="bookshelf.lead.start"><SpineShelf :books="[]" :year="year" /></TopMenu>
        </section>

        <section>
          <h3>{{ texts.motion.name }}</h3>
          <p>{{ texts.motion.about }}</p>
          <p>
            <strong class="sample">{{ texts.motion.sample }}</strong>
          </p>
          <div class="row">
            <AppButton v-for="name in motionNames" :key="name" variant="ghost" @click="playSample($event, name)">
              {{ texts.motion.names[name] }}
            </AppButton>
          </div>
        </section>

        <section>
          <h3>{{ texts.searchAndSort.name }}</h3>
          <p>{{ texts.searchAndSort.about }}</p>
          <SearchAndSort v-model:status="statusFilter" v-model:query="query" :counts="counts">
            <AppButton variant="primary">{{ bookshelf.add }}</AppButton>
          </SearchAndSort>
        </section>

        <section>
          <h3>{{ texts.yearPicker.name }}</h3>
          <p>{{ texts.yearPicker.about }}</p>
          <YearPicker v-model="year" :years="years" />
          <YearPicker v-model="year" :years="[2026]" />
          <YearPicker v-model="year" :years="[]" />
        </section>

        <section>
          <h3>{{ texts.currentlyReading.name }}</h3>
          <p>{{ texts.currentlyReading.about }}</p>
          <CurrentlyReading :books="current" @toggle-favorite="toggleHeart" />
        </section>

        <section>
          <h3>{{ texts.bookShelf.name }}</h3>
          <p>{{ texts.bookShelf.about }}</p>
          <BookShelf :title="bookshelf.readIn(2026)" :books="books" @toggle-favorite="toggleHeart">
            <template #actions><SortMenu v-model="order" /></template>
            <YearPicker v-model="year" :years="[2026, 2025]" />
          </BookShelf>
          <p>{{ texts.bookShelf.allYears }}</p>
          <BookShelf :title="bookshelf.status.read" :books="severalYears" group-by-year @toggle-favorite="toggleHeart">
            <template #actions><SortMenu v-model="order" /></template>
            <YearPicker v-model="year" :years="[2026, 2025]" />
          </BookShelf>
        </section>

        <section>
          <h3>{{ texts.prompts.name }}</h3>
          <p>{{ texts.prompts.about }}</p>
          <PromptFold class="fold-sample" />
          <PromptPage side="right" :index="0" />
          <ConversationPrompts />
        </section>
        <section>
          <h3>{{ texts.wavingDonkey.name }}</h3>
          <p>{{ texts.wavingDonkey.about }}</p>
          <WavingDonkey />
        </section>
        <section>
          <h3>{{ texts.photoPicker.name }}</h3>
          <p>{{ texts.photoPicker.about }}</p>
          <PhotoPicker v-model="photo" />
        </section>
        <section>
          <h3>{{ texts.formSection.name }}</h3>
          <p>{{ texts.formSection.about }}</p>
          <FormSection :title="bookForm.parts.words" folded>{{ texts.formSection.about }}</FormSection>
        </section>
        <section>
          <h3>{{ texts.pageStepper.name }}</h3>
          <p>{{ texts.pageStepper.about }}</p>
          <PageStepper v-model="page" :pages="285" :percent="39" />
        </section>
        <section>
          <h3>{{ texts.iconChoice.name }}</h3>
          <p>{{ texts.iconChoice.about }}</p>
          <IconChoice v-model="format" :label="bookForm.format.label" :options="formats" />
        </section>
        <section>
          <h3>{{ texts.toggleSwitch.name }}</h3>
          <p>{{ texts.toggleSwitch.about }}</p>
          <ToggleSwitch v-model="favorite" :label="bookForm.readBefore">
            <template #icon><AppIcon name="restart" /></template>
          </ToggleSwitch>
        </section>
        <section>
          <h3>{{ texts.ratingRow.name }}</h3>
          <p>{{ texts.ratingRow.about }}</p>
          <RatingRow
            v-model:stars="stars"
            v-model:favorite="favorite"
            :label="bookForm.rating"
            :favorite-label="bookForm.favorite"
          />
        </section>
        <section>
          <h3>{{ texts.askDetails.name }}</h3>
          <p>{{ texts.askDetails.about }}</p>
          <AppButton variant="ghost" @click="isAskingDetails = true">{{ bookForm.askMore.title }}</AppButton>
          <AskDetails
            v-if="isAskingDetails"
            @fill="isAskingDetails = false"
            @skip="isAskingDetails = false"
            @close="isAskingDetails = false"
          />
        </section>
        <section>
          <h3>{{ texts.emptyState.name }}</h3>
          <p>{{ texts.emptyState.about }}</p>
          <EmptyState :title="bookshelf.empty.title" :message="bookshelf.empty.message">
            <template #art><SleepingDonkey /></template>
            <AppButton variant="primary">{{ bookshelf.empty.add }}</AppButton>
          </EmptyState>
          <EmptyState :message="bookshelf.noMatches" />
        </section>

        <section>
          <h3>{{ texts.paperList.name }}</h3>
          <p>{{ texts.paperList.about }}</p>
          <div class="suggestions">
            <TextField v-model="suggested" :label="texts.paperList.label" />
            <PaperList
              :id="`${theme}-suggestions`"
              :label="texts.paperList.label"
              :items="texts.paperList.items"
              :active="1"
              @choose="suggested = $event"
            />
          </div>
        </section>

        <section>
          <h3>{{ texts.toast.name }}</h3>
          <p>{{ texts.toast.about }}</p>
          <div class="row">
            <AppButton variant="ghost" @click="toast.show(texts.toast.message)">{{ texts.toast.show }}</AppButton>
            <AppButton variant="ghost" @click="remove">{{ texts.toast.showDeleted }}</AppButton>
          </div>
        </section>

        <section>
          <h3>{{ texts.confirmDialog.name }}</h3>
          <p>{{ texts.confirmDialog.about }}</p>
          <AppButton variant="ghost" @click="isAsking = true">{{ texts.confirmDialog.open }}</AppButton>
        </section>

        <section>
          <h3>{{ texts.bookForm.name }}</h3>
          <p>{{ texts.bookForm.about }}</p>
          <div class="row">
            <AppButton variant="ghost" @click="showForm()">{{ bookForm.add }}</AppButton>
            <AppButton variant="ghost" @click="showForm(storedBook.id)">{{ bookForm.edit }}</AppButton>
          </div>
          <div class="forms">
            <BookForm :today="TODAY" :dog-ear-count="0" />
            <BookForm :book="storedBook" :today="TODAY" :dog-ear-count="2" />
          </div>
        </section>

        <section>
          <h3>{{ texts.icon.name }}</h3>
          <p>{{ texts.icon.about }}</p>
          <ul class="icons">
            <li v-for="name in iconNames" :key="name"><AppIcon :name="name" />{{ name }}</li>
            <li><AppIcon name="heart" filled />{{ texts.icon.filled }}</li>
          </ul>
        </section>

        <section class="long">
          <h3>{{ texts.long.heading }}</h3>
          <p>{{ texts.long.about }}</p>
          <div class="row">
            <AppButton variant="ghost">{{ texts.long.word }}</AppButton>
            <AppChip :label="texts.long.word" selected />
            <OptionToggle v-model="audiobook" :label="texts.long.word">
              <template #icon><AppIcon name="audiobook" /></template>
            </OptionToggle>
          </div>
          <TextField v-model="longText" :label="texts.long.word" :error="texts.long.word" />
          <SelectField
            v-model="longChoice"
            :label="texts.long.word"
            :options="texts.long.options"
            :error="texts.long.word"
          />
          <StarRating v-model="stars" :label="texts.long.word" />
          <div class="cover"><CornerRibbon kind="reading" :label="texts.long.word" /></div>
          <PageTitle :title="texts.long.word" :level="2">
            <template #back>
              <RoundButton :label="texts.roundButton.back"><AppIcon name="back" /></RoundButton>
            </template>
            <template #actions>
              <AppButton variant="primary">{{ texts.button.primary }}</AppButton>
            </template>
          </PageTitle>
        </section>
      </div>
    </div>

    <ConfirmDialog
      v-if="isAsking"
      :title="texts.confirmDialog.title"
      :message="texts.confirmDialog.message"
      :confirm-label="texts.confirmDialog.confirm"
      :cancel-label="texts.confirmDialog.cancel"
      @confirm="remove"
      @cancel="isAsking = false"
    />
    <AppDialog
      v-if="openForm"
      :key="openForm.key"
      :title="openForm.bookId ? bookForm.edit : bookForm.add"
      @close="formInDialog?.cancel()"
    >
      <template #actions>
        <AppButton variant="primary" type="submit" form="book-form">{{ bookForm.save }}</AppButton>
      </template>
      <BookForm
        id="book-form"
        ref="formInDialog"
        :book="openForm.bookId ? storedBook : undefined"
        :draft="openForm.draft"
        :today="TODAY"
        :dog-ear-count="2"
        @save="saveForm"
        @remove="openForm = undefined"
        @cancel="leaveForm"
      />
    </AppDialog>
    <!-- An open dialog shows the message itself. This one stays, empty, so the next message is read aloud. -->
    <AppToast
      :message="openForm ? '' : toast.message.value"
      :message-id="toast.messageId.value"
      :can-undo="toast.canUndo.value"
      @undo="toast.undo"
      @hold="toast.hold"
    />
  </main>
</template>

<style scoped>
.fold-sample {
  width: 92px;
  height: 92px;
}

.sample {
  display: inline-block;
  font: var(--text-panel-title);
}

.floating {
  position: relative;
  height: 120px;
  transform: translateZ(0);
}

.gallery {
  max-width: 1240px;
  margin-inline: auto;
  padding: var(--space-30) max(5vw, var(--space-16));
}

h1 {
  font: var(--text-page-title);
}

h2 {
  font: var(--text-section-title);
}

h3 {
  font: var(--text-panel-title);
}

p {
  margin: var(--space-6) 0 var(--space-14);
  color: var(--muted);
}

/* Side by side when there is room for it, and below each other on a phone. */
.themes {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 480px), 1fr));
  gap: var(--space-24);
}

/* The colours in tokens.css follow color-scheme, so this shows a theme whatever the device uses. */
.theme {
  padding: var(--space-16);
  border: 1.5px solid var(--line);
  border-radius: var(--radius-panel);
  background: var(--bg);
  color: var(--ink);
}

.light {
  color-scheme: light;
}

.dark {
  color-scheme: dark;
}

section {
  margin-top: var(--space-36);
}

.row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-10);
}

.fields {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr));
  gap: var(--space-14);
}

.forms {
  display: grid;
  gap: var(--space-48);
  max-width: 512px;
  margin-top: var(--space-24);
}

.wide {
  grid-column: 1 / -1;
}

.long {
  display: grid;
  gap: var(--space-14);
}

.cover {
  position: relative;
  width: 133px;
  aspect-ratio: 133 / 200;
  border-radius: 3px var(--radius-book) var(--radius-book) 3px;
  background: var(--book-teal);
}

.covers {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
  gap: var(--space-16);
}

.spines {
  align-items: flex-end;
  padding: var(--space-16);
  background: var(--plum);
}

/* With room for the list under the field. */
.suggestions {
  position: relative;
  max-width: 320px;
  margin-bottom: 170px;
}

.icons {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
  gap: var(--space-12);
  margin: 0;
  padding: 0;
  list-style: none;
}

.icons li {
  display: flex;
  align-items: center;
  gap: var(--space-8);
  font: var(--text-small);
}
</style>
