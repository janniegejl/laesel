<script setup lang="ts">
withDefaults(
  defineProps<{
    /** What the button does. Read aloud, and shown when it is pointed at. */
    label: string
    /** plum is large and filled, for drawing a new random quote. At most one on a page. */
    variant?: 'plain' | 'plum'
    disabled?: boolean
  }>(),
  { variant: 'plain', disabled: false },
)
const emit = defineEmits<{ click: [event: MouseEvent] }>()
</script>

<template>
  <button
    type="button"
    class="round-button"
    :class="variant"
    :aria-label="label"
    :title="label"
    :disabled="disabled"
    @click="emit('click', $event)"
  >
    <slot />
  </button>
</template>

<style scoped>
.round-button {
  display: grid;
  flex: none;
  place-items: center;
  padding: 0;
  border-radius: 50%;
}

.round-button:disabled {
  opacity: 0.55;
  cursor: default;
}

.plain {
  --icon-size: 22px;
  --icon-stroke: 2.2;

  width: 44px;
  height: 44px;
  border: 1.5px solid var(--line);
  background: var(--card);
  color: var(--ink);
  transition:
    color 0.15s,
    border-color 0.15s;
}

.plain:not(:disabled):hover,
.plain:focus-visible {
  border-color: currentColor;
  color: var(--hover);
}

.plum {
  --icon-size: 25px;
  --icon-stroke: 1.9;

  width: 52px;
  height: 52px;
  border: 0;
  background: light-dark(var(--plum-fixed), var(--button));
  box-shadow: var(--shadow-round);
  color: light-dark(var(--on-ribbon), var(--on-button));
  transition: background 0.15s;
}

.plum:not(:disabled):hover {
  background: light-dark(var(--selected), var(--hover));
}
</style>
