<script setup lang="ts">
// A small question when a read book is saved with things missing. Open as long as it is on the page.
import { onBeforeUnmount, onMounted, useId, useTemplateRef } from 'vue'
import { bookForm as texts } from '../../texts/bookForm'
import AppButton from '../atoms/AppButton.vue'

/** `close` is Escape: neither answer, so she is back in the form and nothing is saved. */
const emit = defineEmits<{ fill: []; skip: []; close: [] }>()

const id = useId()
const dialog = useTemplateRef('dialog')
let isTakenAway = false
onMounted(() => dialog.value?.showModal())
/** A press on the dimmed page: neither answer, as with Escape. */
function closeBeside({ target, clientX: x, clientY: y }: MouseEvent) {
  const box = dialog.value?.getBoundingClientRect()
  if (target !== dialog.value || !box) return
  if (x < box.left || x > box.right || y < box.top || y > box.bottom) dialog.value?.close()
}
onBeforeUnmount(() => {
  isTakenAway = true
  dialog.value?.close()
})
</script>

<template>
  <dialog
    ref="dialog"
    class="ask-details"
    :aria-labelledby="`${id}-title`"
    :aria-describedby="`${id}-text`"
    @close.stop="!isTakenAway && emit('close')"
    @click="closeBeside"
  >
    <h2 :id="`${id}-title`">{{ texts.askMore.title }}</h2>
    <p :id="`${id}-text`">{{ texts.askMore.text }}</p>
    <div class="answers">
      <AppButton variant="primary" autofocus @click="emit('fill')">{{ texts.askMore.yes }}</AppButton>
      <AppButton variant="ghost" @click="emit('skip')">{{ texts.askMore.no }}</AppButton>
    </div>
  </dialog>
</template>

<style scoped>
.ask-details {
  width: min(360px, calc(100% - 32px));
  padding: var(--space-24);
  border: 0;
  border-radius: var(--radius-dialog);
  background: var(--card);
  color: var(--ink);
  text-align: center;
}

.ask-details::backdrop {
  background: var(--backdrop);
}

h2 {
  margin: 0;
  font: var(--text-dialog-title);
}

.answers {
  display: grid;
  gap: var(--space-10);
}
</style>
