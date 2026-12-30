<script setup lang="ts">
import { computed, useId } from 'vue'
import { formatDate } from '../../logic/dates'
import { progressPercent } from '../../logic/shelf'
import type { Reading } from '../../logic/years'
import { bookshelf as texts } from '../../texts/bookshelf'
import BookCover from '../molecules/BookCover.vue'

const props = defineProps<{
  /** The books that are being read, in this order. Without any, nothing is shown at all. */
  books: readonly Reading[]
}>()
/** Only the id: the books here are display copies of readings, so look the stored one up before saving. */
const emit = defineEmits<{
  open: [id: string]
  toggleFavorite: [id: string]
  showAuthor: [name: string]
  showClub: []
}>()

const id = useId()

const cards = computed(() =>
  props.books.map((book) => {
    const { pages = 0, currentPage = 0, started } = book
    const percent = progressPercent(book)
    return {
      book,
      percent,
      page: percent === null ? '' : texts.book.page(currentPage, pages),
      started: started ? texts.book.started(formatDate(started)) : '',
    }
  }),
)
</script>

<template>
  <section v-if="books.length > 0" :aria-labelledby="`${id}-title`">
    <h2 :id="`${id}-title`">
      {{ texts.status.reading }} <small>{{ texts.books(books.length) }}</small>
    </h2>
    <ul class="cards" role="list">
      <li v-for="{ book, percent, page, started } in cards" :key="`${book.id}-${book.rereadNumber}`" class="card">
        <BookCover
          :book="book"
          club="link"
          @open="emit('open', $event)"
          @toggle-favorite="emit('toggleFavorite', $event)"
          @show-club="emit('showClub')"
        />
        <div>
          <h3>{{ book.title }}</h3>
          <button
            v-if="book.author"
            type="button"
            class="author"
            :aria-label="texts.filtered.author(book.author)"
            @click="emit('showAuthor', book.author)"
          >
            {{ book.author }}
          </button>
          <template v-if="percent !== null">
            <div class="percent">{{ texts.book.percent(percent) }}</div>
            <div
              class="progress"
              role="progressbar"
              :aria-valuenow="percent"
              aria-valuemin="0"
              aria-valuemax="100"
              :aria-label="texts.book.progress(percent)"
            >
              <div class="done" :style="{ width: `${percent}%` }" />
            </div>
          </template>
          <div class="caption">
            <div v-if="page">{{ page }}</div>
            <div v-if="started">{{ started }}</div>
          </div>
        </div>
      </li>
    </ul>
  </section>
</template>

<style scoped>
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

h2 {
  margin-bottom: var(--space-12);
  font-size: 28px;
}

small {
  margin-left: var(--space-6);
  color: var(--muted);
  font: var(--text-label);
  font-size: 15px;
}

.cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 400px), 1fr));
  gap: var(--space-16);
  margin: 0;
  padding: 0;
  list-style: none;
}

/* On pink, where --hover is too faint for small text in the light theme. */
.card {
  display: grid;
  grid-template-columns: clamp(104px, 34%, 170px) minmax(0, 1fr);
  align-items: center;
  gap: clamp(16px, 4vw, 24px);
  padding: clamp(16px, 4vw, 24px);
  border-radius: var(--radius-surface);
  background: var(--surface-pink);
  overflow-wrap: anywhere;
}

.card:only-child {
  max-width: 680px;
}

h3 {
  font-size: clamp(22px, 3vw, 30px);
}

.author {
  margin-top: var(--space-4);
  font-weight: 300;
}

.percent {
  margin-top: var(--space-16);
  font: var(--text-number-large);
  font-size: 34px;
}

.progress {
  height: 12px;
  margin-top: var(--space-8);
  border-radius: 9px;
  background: var(--progress-track);
}

.done {
  height: 100%;
  border-radius: 9px;
  background: var(--accent);
}

.caption {
  padding-top: var(--space-10);
  color: var(--muted);
  font: var(--text-small);
}
</style>
