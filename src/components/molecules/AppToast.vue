<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import { bookshelf as texts } from '../../texts/bookshelf'

// Have it on the page all the time, also without a message: a screen reader only reads what changes in a place
// it already knows. useToast in src/composables keeps the message and the time.
const props = defineProps<{
  /** One sentence. Empty when there is nothing to say. */
  message: string
  /** Shows the button that takes back what was done. */
  canUndo?: boolean
}>()
const emit = defineEmits<{
  undo: []
  /** True while the user points at the message or has the keyboard on it, so it must stay. */
  hold: [isHeld: boolean]
}>()

const box = useTemplateRef('box')
const hasPointer = ref(false)
const hasFocus = ref(false)
const isHeld = computed(() => hasPointer.value || hasFocus.value)
watch(isHeld, (value) => {
  emit('hold', value)
})

// What disappears under the pointer or the keyboard does not say that they have left it.
watch(
  () => [props.message, props.canUndo],
  () => {
    hasPointer.value &&= box.value !== null
    hasFocus.value = box.value?.contains(document.activeElement) ?? false
  },
  { flush: 'post' },
)
onBeforeUnmount(() => {
  if (isHeld.value) emit('hold', false)
})
</script>

<template>
  <div class="app-toast" role="status">
    <div
      v-if="message"
      ref="box"
      class="box"
      @pointerenter="hasPointer = true"
      @pointerleave="hasPointer = false"
      @focusin="hasFocus = true"
      @focusout="hasFocus = false"
    >
      <span class="message">{{ message }}</span>
      <button v-if="canUndo" type="button" @click="emit('undo')">{{ texts.undo }}</button>
    </div>
  </div>
</template>

<style scoped>
/* Only the message itself can be pointed at, and not the page beside it. */
.app-toast {
  position: fixed;
  z-index: 60;
  right: var(--space-12);
  bottom: var(--space-20);
  left: var(--space-12);
  display: flex;
  justify-content: center;
  pointer-events: none;
}

.box {
  display: flex;
  align-items: center;
  gap: var(--space-12);
  max-width: 100%;
  padding: var(--space-10) var(--space-12) var(--space-10) var(--space-18);
  border-radius: var(--radius-card);
  background: var(--ink);
  box-shadow: var(--shadow-toast);
  color: var(--bg);
  pointer-events: auto;
}

.message {
  max-height: 40vh;
  overflow-wrap: anywhere;
  overflow-y: auto;
}

button {
  flex: none;
  min-height: 44px;
  padding: var(--space-6) var(--space-14);
  border: 0;
  border-radius: var(--radius-field);
  background: var(--accent);
  color: var(--on-accent);
  font-weight: 600;
}

/* The usual ring is too faint on this dark surface, which is light in the dark theme. */
button:focus-visible {
  outline-color: var(--bg);
}
</style>
