<script setup lang="ts">
withDefaults(
  defineProps<{
    /** primary is orange, for the most important action. At most one on a page. */
    variant: 'primary' | 'ghost'
    type?: 'button' | 'submit'
    disabled?: boolean
  }>(),
  { type: 'button', disabled: false },
)
const emit = defineEmits<{ click: [event: MouseEvent] }>()
</script>

<template>
  <button :type="type" class="button" :class="variant" :disabled="disabled" @click="emit('click', $event)">
    <slot />
  </button>
</template>

<style scoped>
.button {
  --icon-size: 20px;
  --icon-stroke: 2;

  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-8);
  max-width: 100%;
  min-height: 44px;
  border-radius: var(--radius-button);
  overflow-wrap: anywhere;
}

.primary {
  padding: var(--space-10) 22px;
  border: 0;
  background: var(--button);
  color: var(--on-button);
  font: var(--text-button-primary);
}

.ghost {
  padding: var(--space-10) var(--space-18);
  border: 1.5px solid var(--line);
  background: transparent;
  color: var(--ink);
  font: var(--text-button);
}

.button:disabled {
  opacity: 0.55;
  cursor: default;
}

@media (hover: hover) {
  .primary:not(:disabled):hover {
    filter: brightness(1.08);
  }

  .ghost:not(:disabled):hover {
    border-color: currentcolor;
    color: var(--hover);
  }
}
</style>
