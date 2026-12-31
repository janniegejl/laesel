<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import { bookshelf as texts } from '../../texts/bookshelf'

// Have it on the page all the time, also without a message: a screen reader only reads what changes in a place
// it already knows. useToast in src/composables keeps the message and the time.
const props = defineProps<{
  /** One sentence. Empty when there is nothing to say. */
  message: string
  /** Another number for each message, so the same words are read aloud when they are shown again. */
  messageId?: number
  /** Shows the button that takes back what was done. */
  canUndo?: boolean
  /** It has been read aloud in another place, so it is only shown here. */
  isTold?: boolean
}>()
const emit = defineEmits<{
  undo: []
  /** True while the user points at the message or has come to it with the keyboard, so it must stay. */
  hold: [isHeld: boolean]
}>()

const box = useTemplateRef('box')
const undoButton = useTemplateRef('undoButton')
const hasPointer = ref(false)
const hasKeyboard = ref(false)
const isHeld = computed(() => hasPointer.value || hasKeyboard.value)
watch(isHeld, (value) => {
  emit('hold', value)
})

const hasFocus = () => box.value?.contains(document.activeElement) ?? false
/** A click with the mouse also puts the focus on the button, but does not keep the message. */
function updateKeyboard() {
  hasKeyboard.value = hasFocus() && (document.activeElement?.matches(':focus-visible') ?? false)
}

/**
 * The message is last on the page, so the keyboard is put on its button when it has no other place. When it was on the
 * button of the message before, it goes to the box instead: there Enter does nothing, and the button comes next.
 */
function placeKeyboard(wasInMessage: boolean) {
  if (!props.canUndo || document.activeElement !== document.body) return
  const place = wasInMessage ? box.value : undoButton.value
  place?.focus({ preventScroll: true })
}

const shown = () => [props.message, props.messageId, props.canUndo]
let hadFocus = false
watch(shown, () => {
  hadFocus = hasFocus()
})
// What disappears under the pointer or the keyboard does not say that they have left it.
watch(
  shown,
  () => {
    placeKeyboard(hadFocus)
    hasPointer.value &&= box.value !== null
    updateKeyboard()
  },
  { flush: 'post' },
)
onBeforeUnmount(() => {
  if (isHeld.value) emit('hold', false)
})
</script>

<template>
  <div class="app-toast" :role="isTold ? undefined : 'status'">
    <div
      v-if="message"
      ref="box"
      class="box"
      tabindex="-1"
      @pointerenter="hasPointer = true"
      @pointerleave="hasPointer = false"
      @focusin="updateKeyboard"
      @focusout="hasKeyboard = false"
    >
      <span :key="`message-${messageId}`" class="message">{{ message }}</span>
      <button v-if="canUndo" :key="`undo-${messageId}`" ref="undoButton" type="button" @click="emit('undo')">
        {{ texts.undo }}
      </button>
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
  background: var(--button);
  color: var(--on-button);
  font-weight: 600;
}

/* The usual ring is too faint on this dark surface, which is light in the dark theme. */
button:focus-visible {
  outline-color: var(--bg);
}

.box {
  animation: appear var(--motion-lift) ease-out;
}
</style>
