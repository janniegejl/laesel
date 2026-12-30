<script setup lang="ts">
import { useAttrs, useId, useTemplateRef } from 'vue'

// Everything else, such as autocomplete, placeholder, required and rows, is passed on to the field itself. A class goes on the whole.
// An id is not used: the field needs its own, which the label and the error point to.
defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    label: string
    /** number gives text too. Never use v-model.number: see the model below. */
    type?: 'text' | 'email' | 'password' | 'number' | 'date'
    /** A large field for several lines. */
    multiline?: boolean
    /** What is wrong and what to do about it. Empty when nothing is wrong. */
    error?: string
  }>(),
  { type: 'text', multiline: false, error: '' },
)
/**
 * Always text, as it stands in the field, also for a number and a date. Never use v-model.number: it would
 * make the value a number while it is typed. Convert it when it is used, and remember that '' is not 0.
 * Naming 'trim' here is what makes v-model.number a type error.
 */
const model = defineModel<string, 'trim'>({ required: true })

const id = useId()
const attrs = useAttrs()
/** What the page itself ties to the field, and then the error. Not computed: Vue does not follow changes in attrs. */
const describedBy = () =>
  [attrs['aria-describedby'], props.error && `${id}-error`].filter(Boolean).join(' ') || undefined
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
      :aria-describedby="describedBy()"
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
