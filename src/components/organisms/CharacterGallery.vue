<script setup lang="ts">
import { dogEars as texts } from '../../texts/dogEars'
import type { Person } from '../../logic/dogEarView'
import type { DogEar } from '../../logic/types'
import AppIcon from '../atoms/AppIcon.vue'
import IconButton from '../atoms/IconButton.vue'

defineProps<{
  people: readonly Person[]
  /** The title of each book, by its id. */
  titles: ReadonlyMap<string, string>
}>()
const emit = defineEmits<{ edit: [dogEar: DogEar]; remove: [dogEar: DogEar]; openBook: [bookId: string] }>()
</script>

<template>
  <ul class="character-gallery">
    <li v-for="person in people" :key="`${person.bookId} ${person.name}`">
      <span class="initial" aria-hidden="true">{{ [...person.name][0]?.toLocaleUpperCase('da') }}</span>
      <div class="about">
        <p class="who">
          <strong>{{ person.name }}</strong> ·
          <button
            type="button"
            class="link"
            :aria-label="texts.openBook(titles.get(person.bookId) ?? '')"
            @click="emit('openBook', person.bookId)"
          >
            {{ titles.get(person.bookId) }}
          </button>
          <template v-if="person.quotes > 0"> · {{ texts.people.quotes(person.quotes) }}</template>
        </p>
        <div v-for="note in person.notes" :key="note.id" class="note">
          <p v-if="note.page" class="page">{{ texts.onPage(note.page) }}</p>
          <p v-if="note.text" class="text">{{ note.text }}</p>
          <div class="actions">
            <IconButton :label="texts.edit(person.name)" @click="emit('edit', note)">
              <AppIcon name="edit" />
            </IconButton>
            <IconButton :label="texts.delete(person.name)" @click="emit('remove', note)">
              <AppIcon name="delete" />
            </IconButton>
          </div>
        </div>
      </div>
    </li>
  </ul>
</template>

<style scoped>
.character-gallery {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 380px), 1fr));
  gap: var(--space-18) var(--space-24);
  margin: 0 0 var(--space-18);
  padding: var(--space-18);
  border-radius: var(--radius-card);
  background: var(--selected-surface);
  list-style: none;
}

li {
  display: flex;
  align-items: flex-start;
  gap: var(--space-12);
  min-width: 0;
}

.initial {
  display: grid;
  flex: none;
  place-items: center;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: var(--plum);
  color: var(--logo);
  font: var(--text-quote);
}

.about {
  flex: 1;
  min-width: 0;
}

p {
  margin: 0;
  overflow-wrap: anywhere;
}

.link {
  padding: 0;
  border: 0;
  background: none;
  color: var(--muted);
  font: inherit;
  text-align: left;
  text-decoration: underline;
  cursor: pointer;
}

.link:hover {
  color: var(--hover);
}

.note {
  margin-top: var(--space-8);
}

.note + .note {
  padding-top: var(--space-8);
  border-top: 1px solid var(--line);
}

.page {
  color: var(--hover);
  font: var(--text-micro);
}

.text {
  white-space: pre-wrap;
}

.actions {
  display: flex;
  margin-left: calc(-1 * var(--space-10));
}
</style>
