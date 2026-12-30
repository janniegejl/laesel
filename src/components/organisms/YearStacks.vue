<script setup lang="ts">
import { coverLook } from '../../logic/covers'
import { rainbowSorted } from '../../logic/rainbow'
import type { Book } from '../../logic/types'
import { bookshelf as texts } from '../../texts/bookshelf'

defineProps<{
  /** The other years, newest first. */
  stacks: readonly { year: number; books: readonly Book[] }[]
  /** By color, as the shelf beside them. */
  isRainbow?: boolean
}>()
const emit = defineEmits<{ choose: [year: number] }>()

/** A stack is at most this high, so the layers of a year with many books are thinner. */
const HIGHEST = 150
const layer = (count: number) => `${Math.min(1.9, HIGHEST / count)}px`

/** A little uneven, and the same every time for the same book. */
function sum(text: string): number {
  let total = 0
  for (const letter of text) total += letter.codePointAt(0) ?? 0
  return total
}
const look = (book: Book, count: number) => ({
  height: layer(count),
  width: `${96 + (sum(book.id) % 25)}px`,
  background: coverLook(book).background,
  translate: `${(sum(book.id) % 7) - 3}px 0`,
})
</script>

<!-- Stands on plum beside the shelf, where there is room for it. -->
<template>
  <ul v-if="stacks.length > 0" class="year-stacks" role="list" :aria-label="texts.stacks.label">
    <li v-for="{ year, books } in stacks" :key="year">
      <button
        type="button"
        :aria-label="texts.stacks.open(year, books.length)"
        :title="texts.books(books.length)"
        @click="emit('choose', year)"
      >
        <b>{{ year }}</b>
        <i
          v-for="book in isRainbow ? rainbowSorted(books) : books"
          :key="book.id"
          :style="look(book, books.length)"
          aria-hidden="true"
        ></i>
      </button>
    </li>
  </ul>
</template>

<style scoped>
.year-stacks {
  display: flex;
  flex: none;
  align-items: flex-end;
  gap: 20px;
  max-width: min(44%, 440px);
  margin: 0;
  padding: var(--space-8) 0 0;
  overflow-x: auto;
  list-style: none;
  scrollbar-width: none;
}

li {
  flex: none;
}

button {
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  align-items: center;
  width: 124px;
  min-height: 44px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--on-plum);
  cursor: pointer;
}

button:hover,
button:focus-visible {
  color: var(--brand-highlight);
}

button:focus-visible {
  outline-color: var(--brand-highlight);
}

b {
  margin-bottom: 7px;
  font: var(--text-panel-title);
}

i {
  display: block;
  border-radius: 1px;
}

@media (max-width: 760px) {
  .year-stacks {
    display: none;
  }
}
</style>
