<script setup lang="ts">
import type { DogEar } from '../../logic/types'
import { dogEars as texts } from '../../texts/dogEars'
import AppIcon from '../atoms/AppIcon.vue'
import IconButton from '../atoms/IconButton.vue'

// Dog-ears whose book is not on the shelf, for example deleted on another device while one was being saved. They
// are never deleted by themselves: a book that is not loaded looks the same.
defineProps<{ dogEars: readonly DogEar[] }>()
const emit = defineEmits<{ remove: [dogEar: DogEar] }>()

const textOf = ({ text, characterName }: DogEar) => [characterName, text].filter(Boolean).join(': ')
</script>

<template>
  <section v-if="dogEars.length > 0" class="orphan-dog-ears">
    <h2>{{ texts.orphans.title }}</h2>
    <p>{{ texts.orphans.message }}</p>
    <ul role="list">
      <li v-for="dogEar in dogEars" :key="dogEar.id">
        <span class="text">{{ textOf(dogEar) }}</span>
        <IconButton :label="texts.orphans.delete(textOf(dogEar))" @click="emit('remove', dogEar)">
          <AppIcon name="delete" />
        </IconButton>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.orphan-dog-ears {
  margin-top: var(--space-24);
  padding-top: var(--space-18);
  border-top: 1px solid var(--line);
}

h2 {
  font: var(--text-panel-title);
}

p {
  color: var(--muted);
}

ul {
  display: grid;
  gap: var(--space-8);
  padding: 0;
  list-style: none;
}

li {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-12);
  padding: var(--space-12);
  border-radius: var(--radius-card);
  background: var(--card);
}

.text {
  min-width: 0;
  overflow-wrap: anywhere;
  white-space: pre-line;
}
</style>
