<script setup lang="ts">
import { useAttrs, useId } from 'vue'

// Everything else, such as required and disabled, is passed on to the field itself. A class goes on the whole.
// An id is not used: the field needs its own, which the label and the error point to.
defineOptions({ inheritAttrs: false })

const props = withDefaults(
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
const attrs = useAttrs()
/** What the page itself ties to the field, and then the error. Not computed: Vue does not follow changes in attrs. */
const describedBy = () =>
  [attrs['aria-describedby'], props.error && `${id}-error`].filter(Boolean).join(' ') || undefined
</script>

<template>
  <div class="select-field" :class="$attrs.class">
    <label :for="id">{{ label }}</label>
    <select
      v-bind="{ ...$attrs, class: undefined }"
      :id="id"
      v-model="model"
      :aria-invalid="error ? true : undefined"
      :aria-describedby="describedBy()"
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
  /* As tall as a text field beside it. The browser draws a list a little lower than a field. */
  min-height: 48px;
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

@media (hover: hover) {
  select:not(:disabled):hover {
    border-color: var(--hover);
    color: var(--hover);
  }
}
</style>
