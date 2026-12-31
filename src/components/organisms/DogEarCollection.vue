<script setup lang="ts">
// The first tab: the year, the books, the large quote, the search and all the cards.
import { computed, ref, watch } from 'vue'
import { galleryOf, largeQuoteOf, mixed, searchDogEars, type Person } from '../../logic/dogEarView'
import { availableYears, booksInYear } from '../../logic/years'
import type { DogEar, StoredBook } from '../../logic/types'
import { dogEars as texts } from '../../texts/dogEars'
import AppButton from '../atoms/AppButton.vue'
import AppChip from '../atoms/AppChip.vue'
import AppIcon from '../atoms/AppIcon.vue'
import DogEarCard from '../molecules/DogEarCard.vue'
import EmptyState from '../molecules/EmptyState.vue'
import SearchField from '../atoms/SearchField.vue'
import YearPicker from '../molecules/YearPicker.vue'

const props = defineProps<{
  books: readonly StoredBook[]
  dogEars: readonly DogEar[]
  /** The one she has just folded. It stands first, and lights up. */
  newId: string
  /** Decides the mixing, so it is the same for as long as she is on the page. */
  draw: string
  /** A narrow screen: a filter for the kind, and six at a time. */
  narrow: boolean
}>()
const emit = defineEmits<{
  edit: [dogEar: DogEar]
  remove: [dogEar: DogEar]
  toggleFavorite: [dogEar: DogEar]
  openBook: [bookId: string]
}>()
/** The page puts the other large parts in. */
defineSlots<{
  strip(props: { books: StoredBook[] }): unknown
  large(props: { dogEar: DogEar; book: StoredBook; hasOthers: boolean; another: () => void }): unknown
  people(props: { people: Person[]; titles: Map<string, string> }): unknown
}>()

/** The chosen book, or an empty text for all. */
const book = defineModel<string>('book', { required: true })
const year = defineModel<number | 'all'>('year', { required: true })
const query = defineModel<string>('query', { required: true })
type Kind = DogEar['kind'] | 'all'
const kind = ref<Kind>('all')
const KINDS = ['all', 'quote', 'note', 'character'] as const

const byId = computed(() => new Map(props.books.map((one) => [one.id, one])))
const titles = computed(() => new Map(props.books.map(({ id, title }) => [id, title])))
const isSearching = computed(() => query.value.trim() !== '')
const years = computed(() => availableYears(props.books))
const inYear = computed(() => new Set(booksInYear(props.books, year.value).map(({ id }) => id)))

/** Without those whose book is not on the shelf. */
const shelved = computed(() => props.dogEars.filter(({ bookId }) => byId.value.has(bookId)))
/** A search covers all books and years, and a chosen book all its years. */
const shown = computed(() => {
  if (isSearching.value) return searchDogEars(shelved.value, props.books, query.value)
  if (book.value) return shelved.value.filter(({ bookId }) => bookId === book.value)
  return shelved.value.filter(({ bookId }) => inYear.value.has(bookId))
})

/** Those she is reading, and those with a dog-ear, of the chosen year. */
const strip = computed(() => {
  const used = new Set(shelved.value.map(({ bookId }) => bookId))
  return props.books
    .filter(({ id, status }) => id === book.value || (inYear.value.has(id) && (used.has(id) || status === 'reading')))
    .toSorted((a, b) => a.title.localeCompare(b.title, 'da'))
})

const ordered = (items: readonly DogEar[]) =>
  mixed(items, props.draw).toSorted((a, b) => Number(b.id === props.newId) - Number(a.id === props.newId))
const quotes = computed(() => ordered(shown.value.filter((one) => one.kind === 'quote')))
const notes = computed(() => ordered(shown.value.filter((one) => one.kind === 'note')))
/** The quotes are counted with each person, so they are found from all that is shown. */
const people = computed(() => galleryOf(shown.value))

const anotherThan = ref<string>()
const another = ref(0)
/** From all years, or from the chosen book. */
const largeFrom = computed(() =>
  book.value ? shelved.value.filter(({ bookId }) => bookId === book.value) : shelved.value,
)
const large = computed(() => largeQuoteOf(largeFrom.value, `${props.draw}${another.value}`, anotherThan.value))
const largeBook = computed(() => byId.value.get(large.value?.bookId ?? ''))
const hasOtherQuotes = computed(() => largeFrom.value.filter((one) => one.kind === 'quote').length > 1)
function findAnother() {
  anotherThan.value = large.value?.id
  another.value += 1
}

const PAGE = 12
const PHONE_PAGE = 6
const extra = ref(0)
watch([book, year, query, kind, () => props.narrow], () => (extra.value = 0))

const wants = (name: DogEar['kind']) => !props.narrow || kind.value === 'all' || kind.value === name
/** How many of each kind are on the screen. On a phone they share one limit, and on a computer only quotes have one. */
const limits = computed(() => {
  if (!props.narrow) {
    const all = book.value || isSearching.value
    return { quote: all ? quotes.value.length : PAGE + extra.value, note: Infinity, character: Infinity }
  }
  // With the large quote alone on the screen, nothing more stands there until she asks.
  const isChosen = book.value !== '' || isSearching.value || kind.value !== 'all' || !large.value
  let room = extra.value + (isChosen ? PHONE_PAGE : 0)
  const take = (wanted: boolean, length: number) => {
    const taken = wanted ? Math.min(room, length) : 0
    room -= taken
    return taken
  }
  return {
    quote: take(wants('quote'), quotes.value.length),
    note: take(wants('note'), notes.value.length),
    character: take(wants('character'), people.value.length),
  }
})
/** The new one must be seen, also on a phone where nothing else is shown yet. */
const visible = computed(() => {
  const isNew = (one: DogEar) => one.id === props.newId
  const first = (items: readonly DogEar[], limit: number) => items.slice(0, Math.max(limit, items.some(isNew) ? 1 : 0))
  return {
    quote: first(quotes.value, limits.value.quote),
    note: first(notes.value, limits.value.note),
    character: people.value.slice(0, limits.value.character),
  }
})

const left = computed(() => {
  const count = (name: DogEar['kind'], total: number) => (wants(name) ? total - visible.value[name].length : 0)
  return (
    count('quote', quotes.value.length) + count('note', notes.value.length) + count('character', people.value.length)
  )
})
const step = computed(() => (props.narrow ? PHONE_PAGE : Math.min(PAGE, left.value)))
const isOpenFor = (items: readonly { id: string }[]) =>
  isSearching.value || items.some(({ id }) => id === props.newId) ? true : undefined
</script>

<template>
  <div class="collection">
    <YearPicker v-if="!isSearching && !book" v-model="year" :years="years" />
    <slot v-if="strip.length > 0" name="strip" :books="strip" />
    <slot
      v-if="large && largeBook && !isSearching"
      name="large"
      :dog-ear="large"
      :book="largeBook"
      :has-others="hasOtherQuotes"
      :another="findAnother"
    />

    <div v-if="narrow" class="kinds" role="group" :aria-label="texts.filter">
      <AppChip
        v-for="name in KINDS"
        :key="name"
        :label="name === 'all' ? texts.all : texts.groups[name]"
        :selected="kind === name"
        @click="kind = name"
      />
    </div>
    <SearchField v-model="query" class="search" :label="texts.search.label" :placeholder="texts.search.placeholder"
      ><AppIcon name="search" :size="20"
    /></SearchField>

    <EmptyState v-if="shown.length === 0" :title="texts.title" :message="isSearching ? texts.noHits : texts.noneHere" />

    <section v-if="visible.quote.length > 0" class="group">
      <h3 v-if="!narrow">
        {{ texts.groups.quote }} <small>{{ quotes.length }}</small>
      </h3>
      <ul>
        <li v-for="dogEar in visible.quote" :key="dogEar.id">
          <DogEarCard
            :dog-ear="dogEar"
            :title="titles.get(dogEar.bookId) ?? ''"
            :is-new="dogEar.id === newId"
            @edit="emit('edit', dogEar)"
            @remove="emit('remove', dogEar)"
            @toggle-favorite="emit('toggleFavorite', dogEar)"
            @open-book="emit('openBook', dogEar.bookId)"
          />
        </li>
      </ul>
    </section>

    <div v-if="!narrow && left > 0" class="more">
      <AppButton variant="ghost" @click="extra += PAGE">{{ texts.more(step) }}</AppButton>
      <p>{{ texts.left(left) }}</p>
    </div>

    <component
      :is="narrow ? 'section' : 'details'"
      v-if="visible.note.length > 0"
      class="group"
      :class="{ folded: !narrow }"
      :open="isOpenFor(notes)"
    >
      <summary v-if="!narrow">
        <h3>
          {{ texts.groups.note }} <small>{{ notes.length }}</small>
        </h3>
        <AppIcon class="chevron" name="chevronDown" :size="22" />
      </summary>
      <ul>
        <li v-for="dogEar in visible.note" :key="dogEar.id">
          <DogEarCard
            :dog-ear="dogEar"
            :title="titles.get(dogEar.bookId) ?? ''"
            :is-new="dogEar.id === newId"
            @edit="emit('edit', dogEar)"
            @remove="emit('remove', dogEar)"
            @open-book="emit('openBook', dogEar.bookId)"
          />
        </li>
      </ul>
    </component>

    <component
      :is="narrow ? 'section' : 'details'"
      v-if="visible.character.length > 0"
      class="group"
      :class="{ folded: !narrow }"
      :open="isOpenFor(people.flatMap(({ notes: about }) => about))"
    >
      <summary v-if="!narrow">
        <h3>
          {{ texts.groups.character }} <small>{{ people.length }}</small>
        </h3>
        <AppIcon class="chevron" name="chevronDown" :size="22" />
      </summary>
      <slot name="people" :people="visible.character" :titles="titles" />
    </component>

    <div v-if="narrow && left > 0" class="more">
      <AppButton variant="ghost" @click="extra += PHONE_PAGE">{{ texts.moreOnPhone }}</AppButton>
      <p>{{ texts.waiting(left) }}</p>
    </div>
  </div>
</template>

<style scoped>
.kinds {
  display: flex;
  gap: var(--space-4);
  margin-bottom: var(--space-12);
}

.kinds :deep(.chip) {
  flex: 1 1 auto;
  padding-inline: var(--space-4);
}

.search {
  max-width: 250px;
  margin: 0 0 var(--space-18) auto;
}

/* Where there is room, it stands on the same line as the first heading. */
@media (min-width: 641px) {
  .search {
    float: right;
    width: 250px;
    margin-left: var(--space-16);
  }

  .group ul,
  .group :deep(.people) {
    clear: both;
  }
}

.group > h3,
summary h3 {
  font-size: clamp(24px, 3vw, 30px);
}

.group {
  margin-bottom: var(--space-24);
}

details.folded {
  margin-bottom: 0;
  border-top: 1.5px solid var(--line);
}

details.folded[open] {
  padding-bottom: var(--space-18);
}

summary {
  display: flex;
  align-items: center;
  min-height: 64px;
  cursor: pointer;
}

h3 {
  margin: 0 0 var(--space-12);
  font: var(--text-panel-title);
}

summary h3 {
  margin: 0;
}

h3 small {
  color: var(--muted);
  font: var(--text-small);
}

.chevron {
  margin-left: auto;
  fill: none;
  stroke: currentcolor;
  transition: transform 0.2s;
}

details[open] .chevron {
  transform: rotate(180deg);
}

ul {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 270px), 1fr));
  gap: var(--space-12);
  margin: 0;
  padding: 0;
  list-style: none;
}

.more {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-8);
  margin-bottom: var(--space-24);
}

.more p {
  margin: 0;
  color: var(--muted);
  font: var(--text-small);
}

@media (max-width: 640px) {
  .search {
    max-width: none;
  }
}
</style>
