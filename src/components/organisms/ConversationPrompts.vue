<script setup lang="ts">
// Sidespring: a picture book with questions for a talk about a book. The whole book turns to the next one.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import { useEvening } from '../../composables/useEvening'
import { sidespring as texts } from '../../texts/sidespring'
import AppChip from '../atoms/AppChip.vue'
import AppIcon from '../atoms/AppIcon.vue'
import RoundButton from '../atoms/RoundButton.vue'
import PromptFold from '../molecules/PromptFold.vue'
import PromptPage from '../molecules/PromptPage.vue'

const MS_PER_LEAF = 620
const MS_BETWEEN = 110
/** Which drawings are light in the lower left corner, where the arrow stands. 1 is light. */
const LIGHT = '101100011100101010100100110110110100'
const SOUNDS = { forward: '/lyd/turn-forward.mp3', back: '/lyd/turn-back.mp3' }

const total = texts.questions.length
const { evening, isAvoidingRepeats, isSoundOn, next, show, back, restart } = useEvening(total)

interface Leaf {
  /** What is on the side that lies on the right, and on the left. Undefined is an empty page. */
  front: number | null | undefined
  back: number | null | undefined
}
/** What lies open under the leaves. */
const left = ref(evening.value.pick)
const right = ref(evening.value.pick)
const leaves = ref<Leaf[]>([])
const isTurning = ref(false)
const leafElements = useTemplateRef('leaf')

const used = computed(() => evening.value.used.length)
const status = computed(() =>
  used.value === total && isAvoidingRepeats.value ? texts.allUsed(total) : texts.used(used.value, total),
)

function playSound(isBack: boolean) {
  if (!isSoundOn.value) return
  // A browser may refuse to play. Then the page just turns without.
  new Audio(isBack ? SOUNDS.back : SOUNDS.forward).play().catch(() => {})
}

/** One leaf goes over, a little after the one above it. Backwards it is the same movement the other way. */
function flip(element: Element, i: number, count: number, isBack: boolean) {
  const flat = { transform: `rotateY(${String(-(count - i) * 0.3)}deg)` }
  const over = { transform: `rotateY(${String(-180 + (i + 1) * 0.3)}deg)` }
  return element.animate(isBack ? [over, flat] : [flat, over], {
    duration: MS_PER_LEAF,
    delay: (isBack ? count - 1 - i : i) * MS_BETWEEN,
    easing: 'cubic-bezier(.45,.05,.35,1)',
    fill: 'both',
  }).finished
}

async function turn(change: () => void, isBack = false, count = isBack ? 6 : 4) {
  if (isTurning.value) return
  const from = evening.value.pick
  change()
  const to = evening.value.pick
  if (to === from) return
  playSound(isBack)
  const isStill = matchMedia('(prefers-reduced-motion: reduce)').matches
  if (isStill || typeof Element.prototype.animate !== 'function') {
    left.value = right.value = to
    return
  }
  isTurning.value = true
  // The outer leaf carries the old page, and the last one the new.
  const [front, behind] = isBack ? [to, from] : [from, to]
  leaves.value = Array.from({ length: count }, (_, i) => ({
    front: i === 0 ? front : undefined,
    back: i === count - 1 ? behind : undefined,
  }))
  if (isBack) left.value = to
  else right.value = to
  await nextTick()
  await Promise.allSettled((leafElements.value ?? []).map((element, i) => flip(element, i, count, isBack)))
  left.value = right.value = to
  leaves.value = []
  isTurning.value = false
}

const forward = () => turn(next)
const goBack = () => turn(back, true, 4)
const startAgain = () => turn(restart, true)

const isFull = ref(false)
const box = useTemplateRef('box')
/**
 * The whole screen, where the browser can give it. An iPhone cannot, and there the book covers the page instead.
 * A browser that says no does the same.
 */
function enterFull() {
  isFull.value = true
  box.value?.requestFullscreen?.().catch(() => {})
}
function leaveFull() {
  isFull.value = false
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
}
function onKey(event: KeyboardEvent) {
  if (event.key === 'Escape') leaveFull()
}
/** She can also leave it the browser's own way. */
function onScreenChange() {
  if (!document.fullscreenElement) isFull.value = false
}
onMounted(() => {
  document.addEventListener('keydown', onKey)
  document.addEventListener('fullscreenchange', onScreenChange)
})
onBeforeUnmount(() => {
  leaveFull()
  document.removeEventListener('keydown', onKey)
  document.removeEventListener('fullscreenchange', onScreenChange)
})
</script>

<template>
  <div ref="box" class="prompts" :class="{ full: isFull }">
    <div class="top">
      <p class="name" aria-hidden="true">{{ texts.title }}</p>
      <p class="count" role="status">{{ status }}</p>
      <AppChip
        class="repeats"
        :label="texts.avoidRepeats"
        :selected="isAvoidingRepeats"
        @click="isAvoidingRepeats = !isAvoidingRepeats"
      >
        <template v-if="isAvoidingRepeats" #icon><AppIcon name="check" /></template>
      </AppChip>
      <AppChip :label="texts.sound" :selected="isSoundOn" @click="isSoundOn = !isSoundOn">
        <template v-if="isSoundOn" #icon><AppIcon name="check" /></template>
      </AppChip>
      <RoundButton :label="texts.restart" @click="startAgain"><AppIcon name="restart" /></RoundButton>
      <RoundButton
        :label="isFull ? texts.leaveFullScreen : texts.fullScreen"
        @click="isFull ? leaveFull() : enterFull()"
      >
        <AppIcon :name="isFull ? 'leaveFullScreen' : 'fullScreen'" />
      </RoundButton>
    </div>

    <div class="table">
      <div class="book">
        <PromptPage side="left" :index="left" />
        <PromptPage side="right" :index="right" aria-live="polite" />
        <PromptFold class="corner" />
        <div v-for="(leaf, i) in leaves" :key="i" ref="leaf" class="leaf" aria-hidden="true">
          <PromptPage side="right" :index="leaf.front ?? null" :is-blank="leaf.front === undefined" />
          <PromptPage side="left" :index="leaf.back ?? null" :is-blank="leaf.back === undefined" />
          <PromptFold v-if="i === 0" class="corner on-leaf" />
        </div>
        <button type="button" class="turn" :aria-label="texts.next" @click="forward" />
        <button
          v-if="evening.before.length > 0 && !isTurning"
          type="button"
          class="previous"
          :class="{ light: evening.pick !== null && LIGHT[evening.pick] === '0' }"
          :aria-label="texts.back"
          :title="texts.back"
          @click="goBack"
        >
          <AppIcon name="back" />
        </button>
      </div>
    </div>

    <details class="all">
      <summary>{{ texts.all(total) }}</summary>
      <ul>
        <li v-for="(question, i) in texts.questions" :key="question">
          <button
            type="button"
            :class="{ used: evening.used.includes(i), open: evening.pick === i }"
            :aria-current="evening.pick === i ? 'true' : undefined"
            @click="turn(() => show(i))"
          >
            <img :src="`/sidespring/${String(i + 1).padStart(2, '0')}.svg`" alt="" loading="lazy" />
            <span
              ><b>#{{ i + 1 }}</b> {{ question }}</span
            >
          </button>
        </li>
      </ul>
    </details>
  </div>
</template>

<style scoped>
.prompts {
  --rim: 14px;
  --edge-width: 30px;
}

.full {
  position: fixed;
  z-index: 50;
  inset: 0;
  overflow: auto;
  padding: clamp(16px, 3vw, 34px);
  background: var(--bg);
}

.top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-10);
  margin-bottom: var(--space-20);
}

p {
  margin: 0;
}

.name {
  font: 600 clamp(28px, 4vw, 38px) var(--font-title);
}

.count {
  margin-right: auto;
  color: var(--muted);
  font: var(--text-small);
}

.book {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  width: 100%;
  aspect-ratio: 2.14;
  padding: var(--rim) var(--edge-width);
  border-radius: 16px;
  background: var(--plum-fixed);
  box-shadow: var(--shadow-toast);
  perspective: 2200px;
}

/* The edges of the other pages. */
.book::before {
  content: '';
  position: absolute;
  inset: var(--rim) 14px;
  border-radius: 8px;
  background: var(--page-edges);
}

.full .table {
  width: min(100%, calc((100dvh - 190px) * 2.14));
  margin-inline: auto;
}

.corner {
  position: absolute;
  top: var(--rim);
  right: var(--edge-width);
  width: 92px;
  height: 92px;
}

.leaf {
  position: absolute;
  top: var(--rim);
  right: var(--edge-width);
  bottom: var(--rim);
  left: 50%;
  transform-origin: 0 50%;
  transform-style: preserve-3d;
  pointer-events: none;
}

.leaf > .prompt-page {
  position: absolute;
  inset: 0;
  backface-visibility: hidden;
}

.leaf > .prompt-page.left {
  transform: rotateY(180deg);
}

.on-leaf {
  top: 0;
  right: 0;
  z-index: 1;
  backface-visibility: hidden;
}

/* The whole book is one button. */
.turn {
  position: absolute;
  z-index: 2;
  inset: 0;
  border: 0;
  border-radius: 16px;
  background: none;
  cursor: pointer;
}

.turn:active {
  transform: none;
}

.previous {
  --icon-size: 26px;

  position: absolute;
  z-index: 3;
  bottom: calc(var(--rim) + 10px);
  left: calc(var(--edge-width) + 10px);
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--plum-fixed);
}

.previous.light {
  color: var(--paper);
}

.all {
  margin-top: var(--space-30);
}

summary {
  min-height: 44px;
  font-weight: 600;
  cursor: pointer;
}

ul {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: var(--space-10);
  margin: var(--space-14) 0 0;
  padding: 0;
  list-style: none;
}

li button {
  display: grid;
  grid-template-columns: 56px 1fr;
  gap: var(--space-12);
  align-items: center;
  width: 100%;
  height: 100%;
  padding: var(--space-8);
  border: 1.5px solid var(--line);
  border-radius: var(--radius-field);
  background: var(--card);
  color: var(--ink);
  font: var(--text-small);
  text-align: left;
}

li button.used {
  color: var(--muted);
}

li button.used img {
  opacity: 0.5;
}

li button.open {
  border-color: var(--ink);
}

li img {
  width: 56px;
  height: 56px;
  border-radius: 6px;
}

@media (max-width: 640px) {
  .prompts {
    --rim: 10px;
    --edge-width: 18px;
  }

  .name {
    margin-right: auto;
  }

  .count {
    order: 9;
    flex-basis: 100%;
    margin: 0;
  }

  /* A book that is open on one page: the spine to the left, and the drawing over the question. */
  .book {
    grid-template-columns: 24px minmax(0, 1fr);
    aspect-ratio: auto;
    height: 560px;
    padding-left: 0;
    border-radius: 0 14px 14px 0;
  }

  .book::before {
    right: 8px;
    left: 24px;
  }

  .book > .left {
    visibility: hidden;
  }

  .leaf {
    left: 24px;
  }

  .corner {
    width: 76px;
    height: 76px;
  }

  .previous,
  .previous.light {
    bottom: 18px;
    left: 34px;
    color: var(--plum-fixed);
  }

  .full .table {
    width: 100%;
  }
}
</style>
