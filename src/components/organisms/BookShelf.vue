<script setup lang="ts">
import { computed, useId } from 'vue'
import type { BookIcon } from '../../logic/bookIcons'
import { formatDate, yearOf } from '../../logic/dates'
import type { Reading } from '../../logic/years'
import { bookshelf as texts } from '../../texts/bookshelf'
import BookCover from '../molecules/BookCover.vue'
import BookIcons from '../molecules/BookIcons.vue'

const props = defineProps<{
  title: string
  /** Shown in this order. Without any, nothing is shown at all. */
  books: readonly Reading[]
  /** Puts a heading over the books of each year, when there are several. Only when the books stand by date. */
  groupByYear?: boolean
  /** On the page of the book club, where every book has the ribbon. */
  hideClubRibbon?: boolean
  /** The icons under each book, by its id. */
  icons?: ReadonlyMap<string, readonly BookIcon[]>
  /** A book that is on its way here: its place is kept, and it is not seen yet. */
  arriving?: string
}>()
/** Only the id: the books here are display copies of readings, so look the stored one up before saving. */
const emit = defineEmits<{
  open: [id: string]
  toggleFavorite: [id: string]
  showAuthor: [name: string]
  showClub: []
  showIcon: [id: string, kind: BookIcon['kind']]
}>()

const id = useId()

const yearRead = ({ finished = '' }: Reading) => yearOf(finished)

const groups = computed(() => {
  const years = [...new Set(props.books.map(yearRead))]
  if (!props.groupByYear || years.length < 2) return [{ key: 'all', heading: '', books: props.books }]
  return years.map((year) => ({
    key: String(year),
    heading: year === null ? texts.years.noDate : String(year),
    books: props.books.filter((book) => yearRead(book) === year),
  }))
})

const readOn = ({ status, finished, rereadNumber }: Reading) =>
  status === 'read' && finished ? texts.book.finished(formatDate(finished), rereadNumber > 0) : ''
</script>

<template>
  <section v-if="books.length > 0" class="book-shelf" :aria-labelledby="`${id}-title`">
    <div class="top">
      <h2 :id="`${id}-title`">
        {{ title }} <small>{{ texts.books(books.length) }}</small>
      </h2>
      <!-- Beside the title, for SortMenu. -->
      <slot name="actions" />
    </div>
    <!-- Between the title and the books, for the choice of year. -->
    <slot />
    <template v-for="group in groups" :key="group.key">
      <h3 v-if="group.heading" class="year">
        {{ group.heading }} <small>{{ texts.books(group.books.length) }}</small>
      </h3>
      <ul class="books" role="list">
        <li
          v-for="book in group.books"
          :key="`${book.id}-${book.rereadNumber}`"
          :data-arriving="(book.id === arriving && book.rereadNumber === 0) || undefined"
        >
          <div class="stand">
            <BookCover
              :book="book"
              show-reading
              :club="hideClubRibbon ? 'hidden' : 'link'"
              @show-club="emit('showClub')"
              @open="emit('open', $event)"
              @toggle-favorite="emit('toggleFavorite', $event)"
            />
          </div>
          <div class="caption">
            <component :is="group.heading ? 'h4' : 'h3'" class="book-title">{{ book.title }}</component>
            <button
              v-if="book.author"
              type="button"
              class="author"
              :aria-label="texts.filtered.author(book.author)"
              @click="emit('showAuthor', book.author)"
            >
              {{ book.author }}
            </button>
            <div v-if="readOn(book)">{{ readOn(book) }}</div>
            <BookIcons
              :title="book.title"
              :icons="icons?.get(book.id) ?? []"
              @choose="emit('showIcon', book.id, $event)"
            />
          </div>
        </li>
      </ul>
    </template>
  </section>
</template>

<style scoped>
[data-arriving] .stand {
  visibility: hidden;
}

button.author {
  display: block;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

button.author:hover {
  color: var(--selected);
}

.top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-4) var(--space-16);
  margin-bottom: var(--space-12);
}

h2 {
  font-size: 28px;
  overflow-wrap: anywhere;
}

small {
  margin-left: var(--space-6);
  color: var(--muted);
  font: var(--text-label);
  font-size: 15px;
}

.year {
  margin: 34px 0 var(--space-14);
  padding-top: var(--space-18);
  border-top: 1.5px solid var(--line);
  font-size: 22px;
}

.year small {
  font-weight: 400;
}

/* The first one stands right under the title, or under the choice of year. */
.book-shelf > .year:not(.books ~ .year) {
  margin-top: 0;
  padding-top: 0;
  border: 0;
}

/* The space at the top is for a book that is lifted. Clipped, as each board reaches far out to both sides. */
.books {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(128px, 1fr));
  gap: var(--space-30) clamp(18px, 3vw, 28px);
  margin: -6px 0 0;
  padding: var(--space-12) var(--space-4) 0 0;
  list-style: none;
  overflow: clip;
}

li {
  padding-inline: var(--space-4);
}

.stand {
  position: relative;
  padding-bottom: var(--space-16);
}

/* The board the books stand on. */
.stand::after {
  content: '';
  position: absolute;
  bottom: 0;
  left: -100vw;
  width: 300vw;
  height: 16px;
  border-bottom: 5px solid var(--edge);
  background: var(--plank);
}

.caption {
  padding-top: var(--space-12);
  color: var(--muted);
  font: var(--text-small);
  overflow-wrap: anywhere;
}

.book-title {
  margin: 0 0 2px;
  color: var(--ink);
  font: var(--text-book-title);
}

.author {
  color: var(--ink);
  font-weight: 300;
}
</style>
