<script setup lang="ts">
import type { Book } from '../../logic/types'
import { bookshelf as texts } from '../../texts/bookshelf'
import AppChip from '../atoms/AppChip.vue'
import AppIcon from '../atoms/AppIcon.vue'

type StatusFilter = Book['status'] | 'all'

defineProps<{
  /** How many books each filter has, whatever is typed in the search. While something is typed they cover all years. */
  counts: Readonly<Record<StatusFilter, number>>
}>()
const status = defineModel<StatusFilter>('status', { required: true })
const query = defineModel<string>('query', { required: true })

const STATUSES = ['all', 'reading', 'read', 'want'] as const
</script>

<template>
  <div class="search-and-sort">
    <div class="filters" role="group" :aria-label="texts.filter">
      <AppChip
        v-for="name in STATUSES"
        :key="name"
        :label="texts.status[name]"
        :count="counts[name]"
        :selected="status === name"
        @click="status = name"
      />
    </div>

    <!-- Together, so the button is never left alone on a line. -->
    <div class="find">
      <div class="search">
        <AppIcon name="search" :size="20" class="magnifier" />
        <input
          v-model="query"
          type="search"
          autocomplete="off"
          :aria-label="texts.search.label"
          :placeholder="texts.search.placeholder"
        />
      </div>

      <!-- The button that adds a book. -->
      <slot />
    </div>
  </div>
</template>

<style scoped>
.search-and-sort {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-10);
}

.filters {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-8);
}

.find {
  display: flex;
  flex: 1 1 510px;
  flex-wrap: wrap;
  gap: var(--space-10);
}

/* On a line with a button there is room for the whole placeholder, except on a phone. There the button fits beside it. */
.search {
  position: relative;
  flex: 1 1 140px;
}

input {
  width: 100%;
  min-height: 44px;
  padding: var(--space-8) var(--space-16) var(--space-8) var(--space-44);
  border: 1.5px solid var(--line);
  border-radius: var(--radius-pill);
  background: var(--card);
  text-overflow: ellipsis;
}

input::placeholder {
  color: var(--muted);
  opacity: 1;
}

.magnifier {
  --icon-stroke: 2;

  position: absolute;
  top: 50%;
  left: var(--space-16);
  color: var(--search-icon);
  transform: translateY(-50%);
  pointer-events: none;
}

/* On a phone the filters stand close, on one line that they fill. With thousands of books, or on a very narrow phone,
   there is no room for that, and the last one moves down. */
@media (max-width: 480px) {
  .filters {
    gap: 2px;
    width: 100%;
  }

  .filters :deep(.chip) {
    flex: 1 1 auto;
    padding-inline: 1px;
    font-size: clamp(14px, 3.8vw, 16px);
    white-space: nowrap;
  }
}
</style>
