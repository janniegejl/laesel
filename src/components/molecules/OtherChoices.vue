<script setup lang="ts">
import { bookshelf } from '../../texts/bookshelf'

defineProps<{
  choices: readonly { value: string; label: string }[]
  current: string
}>()
const emit = defineEmits<{ choose: [value: string] }>()

const same = (a: string, b: string) => a.trim().toLocaleLowerCase('da') === b.trim().toLocaleLowerCase('da')
</script>

<!-- A quiet line under the heading, with the chosen one in orange. -->
<template>
  <nav v-if="choices.length > 0" class="other-choices" :aria-label="bookshelf.filtered.others">
    <button
      v-for="{ value, label } in choices"
      :key="value"
      type="button"
      :aria-current="same(value, current) || undefined"
      @click="emit('choose', value)"
    >
      {{ label }}
    </button>
  </nav>
</template>

<style scoped>
.other-choices {
  display: flex;
  flex-wrap: wrap;
  margin: 0 calc(-1 * var(--space-10)) var(--space-12);
}

button {
  min-height: 44px;
  padding: var(--space-4) var(--space-10);
  border: 0;
  background: none;
  color: var(--muted);
  cursor: pointer;
}

button[aria-current] {
  color: var(--selected);
  font-weight: 600;
}

button:hover {
  color: var(--selected);
}
</style>
