<script setup lang="ts">
import { useTemplateRef, watch } from 'vue'

import { play } from '../../design/motion'
import { dogEars as texts } from '../../texts/dogEars'
import type { Book, DogEar } from '../../logic/types'
import AppIcon from '../atoms/AppIcon.vue'
import IconButton from '../atoms/IconButton.vue'
import RoundButton from '../atoms/RoundButton.vue'
import MiniCover from '../molecules/MiniCover.vue'

const props = defineProps<{
  dogEar: DogEar
  book: Book
  /** There are other quotes to find. */
  hasOthers: boolean
}>()
const emit = defineEmits<{ edit: []; remove: []; toggleFavorite: []; another: []; openBook: [] }>()

const quote = useTemplateRef('quote')
watch(
  () => props.dogEar.id,
  () => {
    play(quote.value?.querySelector('.words'), 'quote')
    play(quote.value?.querySelector('.cover'), 'cover')
    play(quote.value?.querySelector('.another .icon'), 'shuffle')
  },
  { flush: 'post' },
)
</script>

<template>
  <article ref="quote" class="large-quote">
    <MiniCover class="cover" :book="book" />
    <div class="words">
      <p class="text">“{{ dogEar.text }}”</p>
      <p class="from">
        <template v-if="dogEar.characterName">– {{ dogEar.characterName }} · </template>
        <button type="button" class="link" :aria-label="texts.openBook(book.title)" @click="emit('openBook')">
          {{ book.title }}
        </button>
        <template v-if="dogEar.page"> ({{ dogEar.page }})</template>
      </p>
      <div class="actions">
        <IconButton :label="texts.edit(book.title)" @click="emit('edit')"><AppIcon name="edit" /></IconButton>
        <IconButton :label="texts.delete(book.title)" @click="emit('remove')"><AppIcon name="delete" /></IconButton>
        <IconButton
          class="heart"
          :label="texts.favorite(book.title)"
          :pressed="dogEar.isFavorite === true"
          @click="emit('toggleFavorite')"
        >
          <AppIcon name="heart" :filled="dogEar.isFavorite === true" />
        </IconButton>
        <RoundButton v-if="hasOthers" class="another" variant="plum" :label="texts.another" @click="emit('another')">
          <AppIcon name="shuffle" />
        </RoundButton>
      </div>
    </div>
  </article>
</template>

<style scoped>
.large-quote {
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: var(--space-18);
  margin-bottom: var(--space-24);
  padding: var(--space-24) var(--space-24) var(--space-16);
  border-radius: var(--radius-surface) 0 var(--radius-surface) var(--radius-surface);
  background: linear-gradient(225deg, transparent 33px, var(--surface-pink) 33.5px);
}

.large-quote::before {
  content: '';
  position: absolute;
  top: 0;
  right: 0;
  border-style: solid;
  border-width: 23px;
  border-color: transparent transparent var(--line) var(--line);
}

.cover {
  flex: none;
  width: clamp(64px, 8vw, 84px);
}

.words {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: var(--space-12);
  min-width: 0;
}

p {
  margin: 0;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}

.text {
  padding-right: var(--space-24);
  font: var(--text-quote-large);
}

.from {
  color: var(--muted);
  font: var(--text-small);
  white-space: normal;
}

.link {
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.link:hover {
  color: var(--hover);
}

.actions {
  display: flex;
  align-items: center;
  margin-left: calc(-1 * var(--space-10));
}

.heart[aria-pressed='true'] {
  color: var(--selected);
}

.another {
  margin-left: auto;
}

@media (max-width: 480px) {
  .large-quote {
    gap: var(--space-12);
    padding-inline: var(--space-16);
  }
}
</style>
