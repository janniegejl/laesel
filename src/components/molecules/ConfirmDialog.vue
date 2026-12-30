<script setup lang="ts">
import { onBeforeUnmount, onMounted, useId, useTemplateRef } from 'vue'
import AppButton from '../atoms/AppButton.vue'

// Open as long as it is on the page, so show it with v-if and take it away on both events.
withDefaults(
  defineProps<{
    title: string
    /** One line about what happens. */
    message: string
    confirmLabel: string
    /** The cautious choice, which the keyboard starts on. */
    cancelLabel: string
    /** The one that stands out. The cautious one, when the other loses something for good. */
    prominent?: 'confirm' | 'cancel'
  }>(),
  { prominent: 'confirm' },
)
/**
 * One of them, once. Escape and a click beside the box cancel. `confirm` comes while she clicks, so a window can be
 * opened from it, and the keyboard is then back where it came from.
 */
const emit = defineEmits<{ confirm: []; cancel: [] }>()

const id = useId()
const dialog = useTemplateRef('dialog')
let isConfirmed = false

/** Its button can come right under the finger that opened it. Nobody has read the question so soon. */
const MS_TO_READ = 500
let openedAt = 0

const close = () => dialog.value?.close()
function confirm() {
  if (performance.now() - openedAt < MS_TO_READ) return
  isConfirmed = true
  close()
  emit('confirm')
}

/** The browser says so afterwards, however it was closed, and has then given the keyboard back to where it came from. */
function answer() {
  if (!isConfirmed) emit('cancel')
}

onMounted(() => {
  dialog.value?.showModal()
  openedAt = performance.now()
})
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
        <AppButton :variant="prominent === 'cancel' ? 'primary' : 'ghost'" autofocus @click="close">{{
          cancelLabel
        }}</AppButton>
        <AppButton :variant="prominent === 'confirm' ? 'primary' : 'ghost'" @click="confirm">{{
          confirmLabel
        }}</AppButton>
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
