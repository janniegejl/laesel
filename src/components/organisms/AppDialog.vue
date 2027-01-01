<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, useId, useTemplateRef, watch } from 'vue'
import { useToast } from '../../composables/useToast'
import { common } from '../../texts/common'
import AppIcon from '../atoms/AppIcon.vue'
import RoundButton from '../atoms/RoundButton.vue'
import AppToast from '../molecules/AppToast.vue'

// Open as long as it is on the page, so show it with v-if and take it away on `close`.
const props = defineProps<{
  title: string
  /** The content shows the title itself. It is still read aloud. */
  isTitleHidden?: boolean
  /** Room for two things side by side. */
  isWide?: boolean
  /** A press beside the dialog closes it. Only where there is nothing she can write, which would be lost. */
  closesBeside?: boolean
}>()
/** By the back button or Escape, and with `closesBeside` also by a press beside the dialog. */
const emit = defineEmits<{ close: [] }>()

const id = useId()
const dialog = useTemplateRef('dialog')
const content = useTemplateRef('content')
const toast = useToast()
/** Read aloud on the page already, so not again here. */
const toldId = toast.lastTold()
watch(toast.messageId, toast.markTold, { flush: 'post', immediate: true })
const isTold = computed(() => toast.messageId.value === toldId)
const shownToast = computed(() => ({
  messageId: toast.messageId.value,
  canUndo: toast.canUndo.value,
  onUndo: toast.undo,
  onHold: toast.hold,
}))
let isTakenAway = false

const close = () => dialog.value?.close()
/** On the dimmed page: the dialog itself is then what is pressed, at a point outside its box. */
function isBeside({ target, clientX: x, clientY: y }: MouseEvent) {
  const box = dialog.value?.getBoundingClientRect()
  return target === dialog.value && !!box && (x < box.left || x > box.right || y < box.top || y > box.bottom)
}
/** A press that began inside, such as marking some text, does not close it. */
let beganBeside = false
function onPress(event: PointerEvent) {
  beganBeside = isBeside(event)
}
function onClick(event: MouseEvent) {
  if (props.closesBeside && beganBeside && isBeside(event)) close()
}
/** The browser may close it without asking first, for example when Escape is pressed twice. */
function tell() {
  if (!isTakenAway) emit('close')
}

onMounted(() => {
  dialog.value?.showModal()
  // Otherwise the browser starts on the back button.
  content.value?.querySelector<HTMLElement>('input, select, textarea')?.focus()
})
// Only a dialog that is closed gives the keyboard back to where it came from.
onBeforeUnmount(() => {
  isTakenAway = true
  close()
})
</script>

<template>
  <dialog
    ref="dialog"
    class="app-dialog"
    :class="{ wide: isWide }"
    :aria-labelledby="id"
    @close="tell"
    @pointerdown="onPress"
    @click="onClick"
  >
    <div class="top">
      <RoundButton class="leave" :label="common.back" @click="close"><AppIcon name="back" /></RoundButton>
      <h2 :id="id" :class="{ 'out-of-sight': isTitleHidden }">{{ title }}</h2>
      <!-- Stays in sight while the rest is scrolled, so the button that saves belongs here. -->
      <div v-if="$slots.actions" class="actions"><slot name="actions" /></div>
    </div>
    <div ref="content" class="content"><slot /></div>
    <!-- Everything outside an open dialog lies behind it, also the message at the bottom of the page. The page empties its own meanwhile. -->
    <AppToast v-bind="shownToast" :message="isTold ? '' : toast.message.value" />
    <AppToast v-if="isTold && toast.message.value" v-bind="shownToast" is-told :message="toast.message.value" />
  </dialog>
</template>

<style scoped>
@media (prefers-reduced-motion: no-preference) {
  .leave :deep(.icon) {
    transition: transform var(--motion-quick);
  }
}

@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .leave:hover :deep(.icon) {
    transform: translateX(-3px);
  }
}

.out-of-sight {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.app-dialog {
  width: min(560px, calc(100% - 24px));
  max-width: none;
  max-height: calc(100dvh - 24px);
  padding: 0;
  border: 0;
  border-radius: var(--radius-dialog);
  background: var(--bg);
  color: var(--ink);
  overscroll-behavior: contain;
  /* So a field that gets the keyboard is not left under the top. */
  scroll-padding: 90px 0 var(--space-24);
}

.wide {
  width: min(820px, calc(100% - 24px));
}

.app-dialog::backdrop {
  background: var(--backdrop);
}

.top {
  position: sticky;
  z-index: 3;
  top: 0;
  display: flex;
  align-items: center;
  gap: var(--space-14);
  padding: var(--space-18) var(--space-24) var(--space-12);
  background: var(--bg);
}

h2 {
  font: var(--text-dialog-title);
  overflow-wrap: anywhere;
}

.actions {
  display: flex;
  flex: none;
  align-items: center;
  gap: var(--space-4);
  margin-left: auto;
}

.content {
  padding: var(--space-14) var(--space-24) var(--space-24);
}

.app-dialog[open] {
  animation: appear var(--motion-lift) ease-out;
}
</style>
