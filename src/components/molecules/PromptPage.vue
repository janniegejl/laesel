<script setup lang="ts">
// One page of the book in Sidespring: the drawing on the left, the question on the right. On a phone there is only the
// right page, and the drawing stands over the question.
import { LOGO } from '../../design/logo'
import { sidespring as texts } from '../../texts/sidespring'

defineProps<{
  side: 'left' | 'right'
  /** The question, counted from 0. Null is the first page of the book. */
  index: number | null
  /** The back or front of a leaf that has nothing on it. */
  isBlank?: boolean
}>()

/** The ears and the letter under them, as they are drawn in the logo. */
const AE = LOGO.filter(
  ({ part, d }) => part !== 'letter' || ['M796.3', 'M1135.5', 'M1233.5'].some((s) => d.startsWith(s)),
)

const pictureOf = (index: number) => `/sidespring/${String(index + 1).padStart(2, '0')}.svg`
/** A long question is set smaller. */
function sizeOf(question: string) {
  if (question.length < 75) return 'short'
  return question.length < 140 ? 'middle' : 'long'
}
</script>

<template>
  <div class="prompt-page" :class="side">
    <template v-if="!isBlank">
      <div class="art" :class="{ 'only-phone': side === 'right' }">
        <img v-if="index !== null" :src="pictureOf(index)" alt="" />
        <div v-else class="cover">
          <svg viewBox="560 -870 760 900" aria-hidden="true">
            <path v-for="{ d, part } in AE" :key="d" :d="d" :class="part" />
          </svg>
          <p>{{ texts.cover(texts.questions.length) }}</p>
        </div>
      </div>
      <div v-if="side === 'right'" class="words">
        <template v-if="index === null">
          <p class="question short">{{ texts.start }}</p>
          <p class="hint">{{ texts.startHint }}</p>
        </template>
        <template v-else>
          <p class="number">#{{ index + 1 }}</p>
          <p class="question" :class="sizeOf(texts.questions[index] ?? '')">{{ texts.questions[index] }}</p>
        </template>
      </div>
    </template>
  </div>
</template>

<style scoped>
.prompt-page {
  position: relative;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  container-type: inline-size;
  background: var(--paper);
  color: var(--paper-ink);
  text-align: left;
}

.left {
  border-radius: 6px 0 0 6px;
}

.right {
  border-radius: 0 6px 6px 0;
}

/* The shade into the middle of the book. */
.prompt-page::after {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.left::after {
  background: var(--gutter-left);
}

.right::after {
  background: var(--gutter-right);
}

.art {
  flex: 1;
  min-height: 0;
}

.only-phone {
  display: none;
}

img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.cover {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--space-16);
  height: 100%;
  padding: var(--space-16);
  background: var(--book-mustard);
  color: var(--plum-fixed);
  text-align: center;
}

.cover svg {
  width: 46%;
  min-height: 0;
}

.letter {
  fill: var(--plum-fixed);
}

.innerEar {
  fill: var(--book-rose);
}

.fold {
  fill: var(--accent);
}

.cover p {
  margin: 0;
  font: 600 6.6cqi var(--font-title);
}

.words {
  padding: 14cqi 11cqi 0;
}

p {
  margin: 0;
}

.number {
  margin-bottom: var(--space-16);
  color: var(--paper-accent);
  font: 600 6cqi var(--font-title);
}

.question {
  font-family: var(--font-title);
  font-weight: 600;
  line-height: 1.25;
}

.short {
  font-size: 7.4cqi;
}

.middle {
  font-size: 6.2cqi;
}

.long {
  font-size: 5.1cqi;
}

.hint {
  margin-top: var(--space-20);
  color: var(--paper-muted);
}

@media (max-width: 640px) {
  .right .art {
    display: block;
    flex: 0 0 56%;
  }

  .words {
    padding: var(--space-20) var(--space-24) 0;
  }

  .number {
    margin-bottom: var(--space-8);
    font-size: 20px;
  }

  .short,
  .middle {
    font-size: 22px;
  }

  .long {
    font-size: 19px;
  }

  .cover p {
    font-size: 20px;
  }
}
</style>
