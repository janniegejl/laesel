<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useToast } from '../../composables/useToast'
import type { Book } from '../../data/books'
import { matches, sortBooks, type SortKey } from '../../logic/sortBooks'
import { shelf } from '../../texts/shelf'
import AppButton from '../atoms/AppButton.vue'

const props = defineProps<{ books: Book[]; failed?: boolean }>()
const emit = defineEmits<{ open: [id: string]; retry: [] }>()

const router = useRouter()
const { showFailure } = useToast()
const search = ref('')
const sortKey = ref<SortKey>('title')
const input = useTemplateRef<HTMLInputElement>('input')
const visible = computed(() =>
  sortBooks(
    props.books.filter((book) => matches(book, search.value)),
    sortKey.value,
  ),
)

watch(search, async (value) => {
  await router.replace({ query: value ? { q: value } : {} }).catch(showFailure)
})

async function clear() {
  search.value = ''
  await nextTick()
  input.value?.focus()
}

function open(event: MouseEvent, book: Book) {
  if (event.metaKey) return
  emit('open', book.id)
}
</script>

<template>
  <section class="shelf" aria-labelledby="shelf-heading">
    <h2 id="shelf-heading">{{ shelf.heading }}</h2>
    <label>
      {{ shelf.search }}
      <input ref="input" v-model.trim="search" type="search" @keydown.esc="clear" />
    </label>
    <AppButton v-if="failed" :label="shelf.retry" @press="emit('retry')" />
    <p v-else-if="visible.length === 0">{{ shelf.empty }}</p>
    <ul v-else>
      <li v-for="book in visible" :key="book.id">
        <a :href="`/book/${book.id}`" @click.prevent="open($event, book)">{{ book.title }} – {{ book.author }}</a>
        <span v-if="book.rating">{{ book.rating }}/5</span>
        <time v-if="book.finishedAt" :datetime="book.finishedAt">{{ book.finishedAt }}</time>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.shelf {
  display: grid;
  gap: var(--space-16);
  color: var(--ink);
}
</style>
