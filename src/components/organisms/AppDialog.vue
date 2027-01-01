<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import { useToast } from '../../composables/useToast'
import { common } from '../../texts/common'
import AppIcon from '../atoms/AppIcon.vue'
import RoundButton from '../atoms/RoundButton.vue'
import AppToast from '../molecules/AppToast.vue'

// Open as long as it is on the page, so show it with v-if and take it away on `close`.
const props = defineProps<{
  title: string
  /** Is something written that closing would lose? Then a press beside shakes the dialog and leaves it open. */
  isUnsaved?: () => boolean
  /** The content shows the title itself. It is still read aloud. */
  isTitleHidden?: boolean
  /** Room for two things side by side. */
  isWide?: boolean
}>()
/** By the back button, Escape or a press beside a dialog with nothing to lose. */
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
  // She has gone on with what is inside.
  if (!beganBeside) isWarning.value = false
}
const isWarning = ref(false)
const isShaking = ref(false)
async function warn() {
  isWarning.value = true
  isShaking.value = false
  await nextTick()
  // The browser must see it stand still before it can shake once more.
  dialog.value?.getBoundingClientRect()
  isShaking.value = true
}
function onClick(event: MouseEvent) {
  if (!beganBeside || !isBeside(event)) return
  if (props.isUnsaved?.()) void warn()
  else close()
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
    :class="{ wide: isWide, warning: isWarning, shaking: isShaking }"
    :aria-labelledby="id"
    @close="tell"
    @pointerdown="onPress"
    @click="onClick"
    @input="isWarning = false"
  >
    <div class="top">
      <RoundButton class="leave" :label="common.back" @click="close"><AppIcon name="back" /></RoundButton>
      <h2 :id="id" :class="{ 'out-of-sight': isTitleHidden }">{{ title }}</h2>
      <!-- Stays in sight while the rest is scrolled, so the button that saves belongs here. -->
      <div v-if="$slots.actions" class="actions"><slot name="actions" /></div>
      <!-- Over the content, so nothing moves when the words come. -->
      <p class="unsaved" role="status">{{ isWarning ? common.unsaved : '' }}</p>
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

.warning {
  outline: 2px solid var(--accent);
}

.unsaved {
  position: absolute;
  top: 100%;
  left: 50%;
  width: max-content;
  max-width: calc(100% - var(--space-24));
  padding: var(--space-4) var(--space-14);
  border: 1.5px solid var(--accent);
  border-radius: var(--radius-card);
  background: var(--card);
  text-align: center;
  transform: translateX(-50%);
}

.unsaved:empty {
  visibility: hidden;
}

@media (prefers-reduced-motion: no-preference) {
  /* `appear` stays first, or it would begin again when the shake is taken away. */
  .app-dialog.shaking[open] {
    animation:
      appear var(--motion-lift) ease-out,
      shake var(--motion-shake) ease-in-out;
  }
}

/* `appear` moves by `translate`, so this one uses `transform`. */
@keyframes shake {
  20% {
    transform: translate3d(-7px, 0, 0);
  }

  40% {
    transform: translate3d(6px, 0, 0);
  }

  60% {
    transform: translate3d(-4px, 0, 0);
  }

  80% {
    transform: translate3d(2px, 0, 0);
  }
}
</style>
