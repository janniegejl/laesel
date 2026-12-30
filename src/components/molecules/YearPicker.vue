<script setup lang="ts">
import { bookshelf as texts } from '../../texts/bookshelf'

defineProps<{
  /** The years with books, newest first. With fewer than two there is nothing to choose, and nothing is shown. */
  years: readonly number[]
}>()
const chosen = defineModel<number | 'all'>({ required: true })
</script>

<template>
  <nav v-if="years.length > 1" class="year-picker" :aria-label="texts.years.label">
    <button
      v-for="year in [...years, 'all' as const]"
      :key="year"
      type="button"
      :aria-current="year === chosen || undefined"
      @click="chosen = year"
    >
      {{ year === 'all' ? texts.years.all : year }}
    </button>
  </nav>
</template>

<style scoped>
.year-picker {
  display: flex;
  flex-wrap: wrap;
  margin: -6px -10px var(--space-12);
}

button {
  position: relative;
  min-width: 44px;
  min-height: 44px;
  padding: var(--space-4) var(--space-10);
  border: 0;
  background: none;
  color: var(--muted);
}

/* A small dot between the years. */
button:not(:last-child)::after {
  content: '';
  position: absolute;
  top: 50%;
  right: -1.5px;
  width: 3px;
  height: 3px;
  border-radius: 50%;
  background: var(--muted);
  opacity: 0.45;
}

button:hover,
button[aria-current] {
  color: var(--hover);
}

button[aria-current] {
  font-weight: 600;
}
</style>
