<script setup lang="ts">
import { dogEars as texts } from '../../texts/dogEars'
import type { Book } from '../../logic/types'
import MiniCover from '../molecules/MiniCover.vue'

defineProps<{ books: readonly Book[] }>()
/** The id of the chosen book, or an empty text for all of them. */
const chosen = defineModel<string>({ required: true })
</script>

<template>
  <div class="book-strip" role="group" :aria-label="texts.books.label">
    <button type="button" class="all" :aria-pressed="chosen === ''" @click="chosen = ''">
      {{ texts.books.all }}
    </button>
    <button
      v-for="book in books"
      :key="book.id"
      type="button"
      class="book"
      :aria-label="book.title"
      :title="book.title"
      :aria-pressed="chosen === book.id"
      @click="chosen = book.id"
    >
      <MiniCover :book="book" />
    </button>
  </div>
</template>

<style scoped>
.book-strip {
  display: flex;
  align-items: center;
  gap: var(--space-12);
  padding: var(--space-4);
  overflow-x: auto;
}

button {
  flex: none;
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
}

.all {
  width: 64px;
  min-height: 44px;
  color: var(--muted);
  font-weight: 700;
}

.all[aria-pressed='true'] {
  color: var(--hover);
}

.book {
  border-radius: 3px 7px 7px 3px;
  opacity: 0.6;
}

.book:hover,
.book[aria-pressed='true'] {
  opacity: 1;
}

.book-strip {
  scrollbar-color: var(--line) transparent;
  scrollbar-width: thin;
}

.book[aria-pressed='true'] {
  outline: 3px solid var(--selected);
  outline-offset: 1px;
}
</style>
