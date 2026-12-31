<script setup lang="ts">
import type { StoredBook } from '../../logic/types'
import { bookshelf } from '../../texts/bookshelf'
import MiniCover from '../molecules/MiniCover.vue'

defineProps<{ books: readonly StoredBook[] }>()
const emit = defineEmits<{ show: [id: string] }>()
</script>

<!-- The books that are like the one she is looking at, as small covers. -->
<template>
  <div v-if="books.length > 0" class="companion-list">
    <h4>{{ bookshelf.view.companions }}</h4>
    <ul role="list">
      <li v-for="book in books" :key="book.id">
        <button
          type="button"
          :aria-label="bookshelf.book.open(bookshelf.book.by(book.title, book.author ?? ''))"
          :title="book.title"
          @click="emit('show', book.id)"
        >
          <MiniCover :book="book" />
        </button>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.companion-list {
  padding-top: var(--space-12);
  border-top: 1px solid var(--line);
}

h4 {
  margin: 0 0 var(--space-8);
  color: var(--muted);
  font: var(--text-label);
}

ul {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-12);
  margin: 0;
  padding: 0;
  list-style: none;
}

button {
  display: block;
  padding: 0;
  border: 0;
  background: none;
  text-align: left;
  cursor: pointer;
}

@media (prefers-reduced-motion: no-preference) {
  button {
    transition: transform 0.18s;
  }

  button:hover {
    transform: translateY(-4px);
  }
}
</style>
