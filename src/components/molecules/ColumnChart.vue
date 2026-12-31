<script setup lang="ts">
import { computed } from 'vue'
import { bookkeeping as texts } from '../../texts/bookkeeping'

const props = defineProps<{
  /** A column with a key and books in it can be clicked. */
  columns: readonly { name: string; count: number; key?: string }[]
}>()
const emit = defineEmits<{ choose: [key: string] }>()
const highest = computed(() => Math.max(1, ...props.columns.map(({ count }) => count)))
</script>

<!-- The number stands on each column, so it can be read without colors. A screen reader gets the sentence. -->
<template>
  <ul class="column-chart">
    <li v-for="{ name, count, key } in columns" :key="name">
      <span class="read-aloud">{{ texts.columnValue(name, count) }}</span>
      <span class="bar" aria-hidden="true">
        <em v-if="count > 0">{{ count }}</em>
        <i :style="{ height: `${(count / highest) * 100}%` }"></i>
      </span>
      <span class="name" aria-hidden="true">{{ name }}</span>
      <button
        v-if="key && count > 0"
        type="button"
        :aria-label="texts.show(texts.columnValue(name, count))"
        @click="emit('choose', key)"
      ></button>
    </li>
  </ul>
</template>

<style scoped>
.column-chart {
  display: flex;
  justify-content: space-evenly;
  gap: var(--space-4);
  margin: 0;
  padding: 0;
  list-style: none;
}

li {
  position: relative;
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: center;
  max-width: 90px;
  min-width: 0;
}

.bar {
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  align-items: center;
  width: 100%;
  height: 180px;
}

em {
  font: var(--text-small);
  font-style: normal;
  font-weight: 700;
}

/* Over the whole column. */
button {
  position: absolute;
  inset: 0;
  border: 0;
  border-radius: 6px;
  background: none;
  cursor: pointer;
}

i {
  transition: filter var(--motion-quick);
}

li:has(button:hover) i {
  filter: brightness(1.1) saturate(1.2);
}

li:has(button:hover) .name {
  color: var(--selected);
}

i {
  display: block;
  width: 100%;
  min-height: 2px;
  border-radius: 6px 6px 0 0;
  background: var(--column-color, var(--accent));
}

.read-aloud {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.name {
  max-width: 100%;
  color: var(--muted);
  font: var(--text-micro);
  overflow-wrap: anywhere;
  text-align: center;
}
</style>
