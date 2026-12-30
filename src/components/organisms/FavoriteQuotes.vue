<script setup lang="ts">
// The second tab: the quotes she has given a heart, from all years.
import { computed, ref } from 'vue'
import { searchDogEars } from '../../logic/dogEarView'
import type { DogEar, StoredBook } from '../../logic/types'
import { dogEars as texts } from '../../texts/dogEars'
import SelectField from '../atoms/SelectField.vue'
import DogEarCard from '../molecules/DogEarCard.vue'
import EmptyState from '../molecules/EmptyState.vue'
import AppIcon from '../atoms/AppIcon.vue'
import SearchField from '../atoms/SearchField.vue'

const props = defineProps<{
  books: readonly StoredBook[]
  dogEars: readonly DogEar[]
}>()
const emit = defineEmits<{
  edit: [dogEar: DogEar]
  remove: [dogEar: DogEar]
  toggleFavorite: [dogEar: DogEar]
  openBook: [bookId: string]
}>()

const query = ref('')
const order = ref('newest')
const orders = [
  { value: 'newest', label: texts.favorites.newest },
  { value: 'book', label: texts.favorites.byBook },
]

const titles = computed(() => new Map(props.books.map(({ id, title }) => [id, title])))
const all = computed(() =>
  props.dogEars.filter(
    ({ kind, isFavorite, bookId }) => kind === 'quote' && isFavorite === true && titles.value.has(bookId),
  ),
)
const lead = computed(() => texts.favorites.lead(all.value.length, new Set(all.value.map((one) => one.bookId)).size))

const titleOf = ({ bookId }: DogEar) => titles.value.get(bookId) ?? ''
const shown = computed(() =>
  searchDogEars(all.value, props.books, query.value).toSorted((a, b) =>
    order.value === 'book'
      ? titleOf(a).localeCompare(titleOf(b), 'da') || (a.page ?? Infinity) - (b.page ?? Infinity)
      : (b.addedAt ?? 0) - (a.addedAt ?? 0),
  ),
)
</script>

<template>
  <div class="favorite-quotes">
    <EmptyState v-if="all.length === 0" :title="texts.favorites.empty.title" :message="texts.favorites.empty.message" />
    <template v-else>
      <h3>{{ texts.favorites.title }}</h3>
      <p class="lead">{{ lead }}</p>
      <div class="bar">
        <SearchField
          v-model="query"
          class="search"
          :label="texts.favorites.search"
          :placeholder="texts.favorites.search"
          ><AppIcon name="search" :size="20"
        /></SearchField>
        <SelectField v-model="order" class="order" :label="texts.favorites.sort" :options="orders" />
      </div>
      <p v-if="shown.length === 0" class="lead">{{ texts.favorites.noHits }}</p>
      <ul v-else>
        <li v-for="dogEar in shown" :key="dogEar.id">
          <DogEarCard
            :dog-ear="dogEar"
            :title="titleOf(dogEar)"
            @edit="emit('edit', dogEar)"
            @remove="emit('remove', dogEar)"
            @toggle-favorite="emit('toggleFavorite', dogEar)"
            @open-book="emit('openBook', dogEar.bookId)"
          />
        </li>
      </ul>
    </template>
  </div>
</template>

<style scoped>
h3 {
  margin: 0;
  font: var(--text-section-title);
}

.lead {
  margin: var(--space-4) 0 var(--space-18);
  color: var(--muted);
}

.bar {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: var(--space-12);
  margin-bottom: var(--space-18);
}

.search {
  flex: 1 1 260px;
}

.order {
  flex: 1 1 200px;
}

ul {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 270px), 1fr));
  gap: var(--space-12);
  margin: 0;
  padding: 0;
  list-style: none;
}
</style>
