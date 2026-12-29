<script setup lang="ts">
import { onUnmounted, ref } from 'vue'
import { watchBooks, type Book } from '../../data/books'
import BookShelf from '../organisms/BookShelf.vue'

const books = ref<Book[]>([])
const failed = ref(false)
onUnmounted(
  watchBooks(
    'me',
    (found) => {
      books.value = found
    },
    () => {
      failed.value = true
    },
  ),
)
</script>

<template>
  <main><BookShelf :books="books" :failed="failed" /></main>
</template>
