<script setup lang="ts">
import { onUnmounted, ref } from 'vue'
import { useToast } from '../../composables/useToast'
import { watchBooks, type Book } from '../../data/books'
import BookShelf from '../organisms/BookShelf.vue'
import PageFrame from '../templates/PageFrame.vue'

const books = ref<Book[]>([])
const failed = ref(false)
const { showFailure } = useToast()
onUnmounted(
  watchBooks(
    'me',
    (found) => {
      books.value = found
    },
    () => {
      failed.value = true
      showFailure()
    },
  ),
)
</script>

<template>
  <PageFrame><BookShelf :books="books" :failed="failed" /></PageFrame>
</template>
