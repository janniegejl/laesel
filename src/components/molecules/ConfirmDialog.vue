<script setup lang="ts">
import { onBeforeUnmount, onMounted, useId, useTemplateRef } from 'vue'
import AppButton from '../atoms/AppButton.vue'

// Open as long as it is on the page, so show it with v-if and take it away on both events.
defineProps<{
  title: string
  /** One line about what happens. */
  message: string
  confirmLabel: string
  /** The cautious choice, which the keyboard starts on. */
  cancelLabel: string
}>()
/** One of them, once. Escape and a click beside the box cancel. */
const emit = defineEmits<{ confirm: []; cancel: [] }>()

const id = useId()
const dialog = useTemplateRef('dialog')
let isConfirmed = false

const close = () => dialog.value?.close()
function confirm() {
  isConfirmed = true
  close()
}

/** The browser says so afterwards, however it was closed, and has then given the keyboard back to where it came from. */
function answer() {
  if (isConfirmed) emit('confirm')
  else emit('cancel')
}

onMounted(() => dialog.value?.showModal())
// Taken away by the page itself: only a dialog that is closed gives the keyboard back.
onBeforeUnmount(close)
</script>

<template>
  <dialog
    ref="dialog"
    class="confirm-dialog"
    role="alertdialog"
    :aria-labelledby="`${id}-title`"
    :aria-describedby="`${id}-message`"
    @close="answer"
    @click.self="close"
  >
    <div class="content">
      <h2 :id="`${id}-title`">{{ title }}</h2>
      <p :id="`${id}-message`">{{ message }}</p>
      <div class="choices">
        <AppButton variant="ghost" autofocus @click="close">{{ cancelLabel }}</AppButton>
        <AppButton variant="primary" @click="confirm">{{ confirmLabel }}</AppButton>
      </div>
    </div>
  </dialog>
</template>

<style scoped>
/* No space of its own, so a click on the dialog itself is always beside the box. */
.confirm-dialog {
  width: min(420px, calc(100% - 32px));
  padding: 0;
  border: 0;
  border-radius: var(--radius-dialog);
  background: var(--bg);
  color: var(--ink);
}

.confirm-dialog::backdrop {
  background: var(--backdrop);
}

.content {
  padding: clamp(24px, 6vw, 34px);
  text-align: center;
  overflow-wrap: anywhere;
}

h2 {
  font-size: clamp(25px, 6vw, 30px);
  line-height: 1.15;
  text-wrap: balance;
}

p {
  margin: var(--space-12) 0 var(--space-24);
  color: var(--muted);
  font-size: 17px;
  line-height: 1.5;
  text-wrap: pretty;
}

.choices {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--space-10);
}
</style>
