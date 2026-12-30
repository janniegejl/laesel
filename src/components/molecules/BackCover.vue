<script setup lang="ts">
import { computed } from 'vue'
import { barcodeOf, digitsOf } from '../../logic/barcode'
import { coverLook } from '../../logic/covers'
import type { Book } from '../../logic/types'
import { bookshelf } from '../../texts/bookshelf'
import AppButton from '../atoms/AppButton.vue'
import AppIcon from '../atoms/AppIcon.vue'

const props = defineProps<{ book: Book }>()
const emit = defineEmits<{ writeSummary: []; turn: [] }>()

const texts = bookshelf.view
/** A file in public/ is named by its address, and is not built into the code. */
const DONKEY = '/aeslet-taenker.svg'
const look = computed(() => coverLook(props.book))
const summary = computed(() => props.book.summary?.trim() ?? '')
/** A long text is made smaller, from 4.9 to 3.6 hundredths of the width, so it can be there. */
const size = computed(() => `${Math.max(3.6, Math.min(4.9, 4.9 - (summary.value.length - 300) / 460))}cqi`)
const bars = computed(() => barcodeOf(props.book.isbn ?? ''))
const facts = computed(() => {
  const { publisher, published, pages, size: measures } = props.book
  return [
    [publisher, published].filter(Boolean).join(' '),
    pages ? texts.pages(pages) : '',
    measures ? texts.size(measures.w, measures.h) : '',
  ].filter(Boolean)
})
</script>

<!-- As wide as the element around it, in the color of the book. A click beside the button turns it back. -->
<template>
  <div class="back-cover" :style="{ background: look.background, color: look.text }" @click="emit('turn')">
    <template v-if="summary">
      <h3>{{ book.title }}</h3>
      <p class="summary" :style="{ fontSize: size }">{{ summary }}</p>
    </template>
    <div v-else class="ask">
      <h3>{{ texts.ask }}</h3>
      <AppButton variant="ghost" class="write" @click.stop="emit('writeSummary')">
        <AppIcon name="edit" />{{ texts.writeSummary }}
      </AppButton>
      <img :src="DONKEY" alt="" />
    </div>
    <footer>
      <div>
        <div v-for="fact in facts" :key="fact">{{ fact }}</div>
      </div>
      <div v-if="bars" class="barcode" aria-hidden="true">
        <svg viewBox="0 0 95 30" preserveAspectRatio="none">
          <template v-for="(bar, at) in bars" :key="at">
            <rect v-if="bar === '1'" :x="at" width="1.03" height="30" />
          </template>
        </svg>
        {{ digitsOf(book.isbn ?? '') }}
      </div>
    </footer>
  </div>
</template>

<style scoped>
.back-cover {
  container-type: inline-size;
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
  border-radius: 7px 3px 3px 7px;
  cursor: pointer;
}

h3 {
  margin: 0 0 3.4cqi;
  font-size: 7.4cqi;
  line-height: 1.12;
  overflow-wrap: anywhere;
}

.summary,
.ask {
  flex: 1;
  min-height: 0;
  margin: 0;
}

.summary,
h3,
footer,
.ask > .write {
  margin-inline: 9cqi;
}

h3:first-child,
.ask h3 {
  margin-top: 9cqi;
}

.summary {
  overflow-y: auto;
  line-height: 1.5;
  white-space: pre-line;
}

.ask {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
}

.ask .write {
  border-color: currentcolor;
  color: inherit;
}

img {
  width: 70%;
  min-height: 0;
  margin: auto auto 0;
}

footer {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: var(--space-10);
  padding-block: 3cqi 7cqi;
  font-size: max(11px, 4cqi);
}

/* A barcode is black on white, whatever the color of the book. */
.barcode {
  flex: none;
  width: 37cqi;
  padding: 2cqi 2.6cqi;
  border-radius: 2px;
  background: var(--paper);
  color: var(--paper-sheet-text);
  font-size: 3.6cqi;
  text-align: center;
}

.barcode svg {
  display: block;
  width: 100%;
  height: 11cqi;
  fill: currentcolor;
}
</style>
