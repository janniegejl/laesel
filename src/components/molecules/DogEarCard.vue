<script setup lang="ts">
import { onMounted, useTemplateRef, watch } from 'vue'

import { play } from '../../design/motion'
import { dogEars as texts } from '../../texts/dogEars'
import type { DogEar } from '../../logic/types'
import AppIcon from '../atoms/AppIcon.vue'
import IconButton from '../atoms/IconButton.vue'

const props = defineProps<{
  dogEar: DogEar
  /** The title of its book. */
  title: string
  /** It was folded a moment ago, and lights up. */
  isNew?: boolean
}>()
const emit = defineEmits<{ edit: []; remove: []; toggleFavorite: []; openBook: [] }>()

const card = useTemplateRef('card')
const land = () => props.isNew && play(card.value, 'land')
onMounted(land)
watch(() => props.isNew, land, { flush: 'post' })
</script>

<template>
  <article ref="card" class="dog-ear-card" :class="{ fresh: isNew }">
    <p class="book">
      <button type="button" class="link" :aria-label="texts.openBook(title)" @click="emit('openBook')">
        {{ title }}
      </button>
      <span v-if="dogEar.page">({{ dogEar.page }})</span>
      <span v-if="isNew" class="told">{{ texts.justFolded }}</span>
    </p>
    <p v-if="dogEar.kind === 'character'" class="name">{{ dogEar.characterName }}</p>
    <p v-if="dogEar.text" class="text" :class="dogEar.kind">
      {{ dogEar.kind === 'quote' ? `“${dogEar.text}”` : dogEar.text }}
    </p>
    <p v-if="dogEar.kind === 'quote' && dogEar.characterName" class="speaker">– {{ dogEar.characterName }}</p>
    <div class="actions">
      <IconButton :label="texts.edit(title)" @click="emit('edit')"><AppIcon name="edit" /></IconButton>
      <IconButton :label="texts.delete(title)" @click="emit('remove')"><AppIcon name="delete" /></IconButton>
      <IconButton
        v-if="dogEar.kind === 'quote'"
        class="heart"
        :label="texts.favorite(title)"
        :pressed="dogEar.isFavorite === true"
        @click="emit('toggleFavorite')"
      >
        <AppIcon name="heart" :filled="dogEar.isFavorite === true" />
      </IconButton>
    </div>
  </article>
</template>

<style scoped>
.dog-ear-card {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: var(--space-8);
  height: 100%;
  padding: var(--space-16) var(--space-18) var(--space-8);
  border-radius: var(--radius-card) 0 var(--radius-card) var(--radius-card);
  background: linear-gradient(225deg, transparent 15px, var(--card) 15.5px);
  transition: background-color 0.4s;
}

.dog-ear-card::before {
  content: '';
  position: absolute;
  top: 0;
  right: 0;
  width: 0;
  height: 0;
  border-style: solid;
  border-width: 11px;
  border-color: transparent transparent var(--accent) var(--accent);
}

.fresh {
  background: linear-gradient(225deg, transparent 15px, var(--highlight-new) 15.5px);
}

p {
  margin: 0;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}

.book {
  padding-right: var(--space-24);
  color: var(--hover);
  font: var(--text-micro);
}

.link {
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  font-weight: 700;
  text-align: left;
  text-transform: uppercase;
  cursor: pointer;
}

.link:hover {
  text-decoration: underline;
}

.told {
  float: right;
}

.name {
  font: var(--text-book-title);
}

.quote {
  font: var(--text-quote);
}

.speaker {
  color: var(--muted);
  font: var(--text-small);
}

.actions {
  display: flex;
  margin: auto 0 0 calc(-1 * var(--space-10));
}

.heart {
  margin-left: auto;
}

.heart[aria-pressed='true'] {
  color: var(--selected);
}
</style>
