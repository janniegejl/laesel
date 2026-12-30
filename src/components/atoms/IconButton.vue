<script setup lang="ts">
// Without `pressed: undefined` Vue turns a missing `pressed` into false, and every button would be read as on/off.
withDefaults(
  defineProps<{
    /** What the button does and to what, such as the title of the book. Read aloud. */
    label: string
    /** Shown when the button is pointed at. The label, when it is left out. */
    tooltip?: string
    /** Only for a button that is on or off, such as the heart. */
    pressed?: boolean
    disabled?: boolean
  }>(),
  { tooltip: undefined, pressed: undefined, disabled: false },
)
const emit = defineEmits<{ click: [event: MouseEvent] }>()
</script>

<template>
  <button
    type="button"
    class="icon-button"
    :aria-label="label"
    :title="tooltip ?? label"
    :aria-pressed="pressed"
    :disabled="disabled"
    @click="emit('click', $event)"
  >
    <slot />
  </button>
</template>

<style scoped>
.icon-button {
  --icon-size: 19px;
  --icon-stroke: 1.8;

  display: grid;
  flex: none;
  place-items: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--muted);
  transition: color 0.15s;
}

.icon-button:not(:disabled):hover,
.icon-button:focus-visible {
  color: var(--hover);
}

.icon-button:disabled {
  opacity: 0.55;
  cursor: default;
}
</style>
