<script setup lang="ts">
import { useId, useTemplateRef } from 'vue'

// Everything else, such as autocomplete, placeholder, required and rows, is passed on to the field itself. A class goes on the whole.
defineOptions({ inheritAttrs: false })

withDefaults(
  defineProps<{
    label: string
    type?: 'text' | 'email' | 'password' | 'number' | 'date'
    /** A large field for several lines. */
    multiline?: boolean
    /** What is wrong and what to do about it. Empty when nothing is wrong. */
    error?: string
  }>(),
  { type: 'text', multiline: false, error: '' },
)
/** Always text, as it stands in the field, also for a number and a date. */
const model = defineModel<string>({ required: true })

const id = useId()
const field = useTemplateRef<HTMLInputElement | HTMLTextAreaElement>('field')

const update = (event: Event) => {
  model.value = (event.target as HTMLInputElement | HTMLTextAreaElement).value
}

defineExpose({ focus: () => field.value?.focus() })
</script>

<template>
  <div class="text-field" :class="$attrs.class">
    <label :for="id">{{ label }}</label>
    <component
      :is="multiline ? 'textarea' : 'input'"
      v-bind="{ ...$attrs, class: undefined }"
      :id="id"
      ref="field"
      class="input"
      :type="multiline ? undefined : type"
      :value="model"
      :aria-invalid="error ? true : undefined"
      :aria-describedby="error ? `${id}-error` : undefined"
      @input="update"
    />
    <p v-if="error" :id="`${id}-error`" class="error" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
.text-field {
  display: grid;
  align-content: start;
  gap: var(--space-4);
}

label {
  font: var(--text-label);
  overflow-wrap: anywhere;
}

.input {
  width: 100%;
  min-height: 44px;
  padding: var(--space-10) var(--space-12);
  border: 1.5px solid var(--line);
  border-radius: var(--radius-field);
  background: var(--card);
  color: var(--ink);
}

textarea {
  resize: vertical;
}

.input::placeholder {
  color: var(--muted);
  opacity: 1;
}

.input[aria-invalid='true'] {
  border-color: var(--error);
}

.input:disabled {
  opacity: 0.55;
}

.error {
  margin: 0;
  color: var(--error);
  font: var(--text-small);
  overflow-wrap: anywhere;
}
</style>
