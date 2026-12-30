<script setup lang="ts">
withDefaults(
  defineProps<{
    label: string
    /** field is for forms and always shows its icon. pill is for a page and only shows it when on. */
    variant?: 'field' | 'pill'
    disabled?: boolean
  }>(),
  { variant: 'field', disabled: false },
)
const checked = defineModel<boolean>({ required: true })
</script>

<template>
  <label class="option" :class="variant">
    <input v-model="checked" type="checkbox" :disabled="disabled" />
    <slot v-if="variant === 'field' || checked" name="icon" :checked="checked" />
    <span>{{ label }}</span>
  </label>
</template>

<style scoped>
.option {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: var(--space-8);
  max-width: 100%;
  min-height: 44px;
  border: 1.5px solid var(--line);
  background: var(--card);
  color: var(--ink);
  cursor: pointer;
  overflow-wrap: anywhere;
}

.field {
  --icon-size: 22px;
  --icon-stroke: 2;

  padding: var(--space-4) var(--space-16) var(--space-4) var(--space-12);
  border-radius: var(--radius-field);
  font: var(--text-option);
}

.pill {
  --icon-size: 19px;
  --icon-stroke: 2.2;

  padding: var(--space-8) var(--space-18);
  border-radius: var(--radius-control);
  font: var(--text-button);
}

/* The real checkbox lies invisibly on top, also on the border, so keyboard, mouse and screen readers all use it. */
input {
  position: absolute;
  inset: -1.5px;
  width: calc(100% + 3px);
  height: calc(100% + 3px);
  margin: 0;
  opacity: 0;
  cursor: inherit;
}

.option:has(:checked) {
  border-color: light-dark(var(--selected), var(--hover));
  background: var(--selected-surface);
}

.option:not(:has(:disabled)):hover {
  border-color: var(--hover);
}

.option:has(:focus-visible) {
  outline: 3px solid var(--hover);
  outline-offset: 2px;
}

.option:has(:disabled) {
  opacity: 0.55;
  cursor: default;
}
</style>
