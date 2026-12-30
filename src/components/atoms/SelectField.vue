<script setup lang="ts">
import { useId } from 'vue'

// Everything else, such as required and disabled, is passed on to the field itself. A class goes on the whole.
defineOptions({ inheritAttrs: false })

withDefaults(
  defineProps<{
    label: string
    options: readonly { readonly value: string; readonly label: string }[]
    /** What is wrong and what to do about it. Empty when nothing is wrong. */
    error?: string
  }>(),
  { error: '' },
)
/** The value of the chosen option. */
const model = defineModel<string>({ required: true })

const id = useId()
</script>

<template>
  <div class="select-field" :class="$attrs.class">
    <label :for="id">{{ label }}</label>
    <select
      v-bind="{ ...$attrs, class: undefined }"
      :id="id"
      v-model="model"
      :aria-invalid="error ? true : undefined"
      :aria-describedby="error ? `${id}-error` : undefined"
    >
      <option v-for="option in options" :key="option.value" :value="option.value">{{ option.label }}</option>
    </select>
    <p v-if="error" :id="`${id}-error`" class="error" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
.select-field {
  display: grid;
  align-content: start;
  gap: var(--space-4);
}

label {
  font: var(--text-label);
  overflow-wrap: anywhere;
}

select {
  width: 100%;
  min-height: 44px;
  padding: var(--space-10) var(--space-12);
  border: 1.5px solid var(--line);
  border-radius: var(--radius-field);
  background: var(--card);
  color: var(--ink);
  text-overflow: ellipsis;
}

select:not(:disabled):hover,
select:focus-visible {
  color: var(--hover);
}

option {
  color: var(--ink);
}

select[aria-invalid='true'] {
  border-color: var(--error);
}

select:disabled {
  opacity: 0.55;
}

.error {
  margin: 0;
  color: var(--error);
  font: var(--text-small);
  overflow-wrap: anywhere;
}
</style>
