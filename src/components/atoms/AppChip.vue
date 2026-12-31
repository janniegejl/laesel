<script setup lang="ts">
// Without `selected: undefined` Vue turns a missing `selected` into false, and an ordinary action would be read as on/off.
withDefaults(
  defineProps<{
    label: string
    /** How many the filter finds. Shown after a dot. */
    count?: number
    /** For a filter that is on or off. Leave it out for an ordinary action. */
    selected?: boolean
    disabled?: boolean
  }>(),
  { count: undefined, selected: undefined, disabled: false },
)
const emit = defineEmits<{ click: [event: MouseEvent] }>()
</script>

<template>
  <button type="button" class="chip" :aria-pressed="selected" :disabled="disabled" @click="emit('click', $event)">
    <slot name="icon" />
    <span
      >{{ label }}<template v-if="count !== undefined"> · {{ count.toLocaleString('da-DK') }}</template></span
    >
  </button>
</template>

<style scoped>
.chip {
  --icon-size: 20px;
  --icon-stroke: 2;

  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-8);
  max-width: 100%;
  min-height: 44px;
  padding: var(--space-8) var(--space-16);
  border: 1.5px solid var(--line);
  border-radius: var(--radius-control);
  background: var(--card);
  color: var(--ink);
  font: var(--text-button);
  overflow-wrap: anywhere;
}

.chip[aria-pressed='true'] {
  border-color: var(--ink);
  background: var(--ink);
  color: var(--bg);
}

.chip:disabled {
  opacity: 0.55;
  cursor: default;
}

@media (hover: hover) {
  .chip:not(:disabled, [aria-pressed='true']):hover {
    border-color: currentcolor;
    color: var(--hover);
  }
}
</style>
