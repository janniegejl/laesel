<script setup lang="ts">
import type { BookIcon } from '../../logic/bookIcons'
import { bookshelf } from '../../texts/bookshelf'
import AppIcon from '../atoms/AppIcon.vue'
import IconButton from '../atoms/IconButton.vue'

defineProps<{
  title: string
  icons: readonly BookIcon[]
}>()
const emit = defineEmits<{ choose: [kind: BookIcon['kind']] }>()

const PICTURES = {
  summary: 'summary',
  review: 'star',
  quote: 'quote',
  note: 'note',
  character: 'person',
  back: 'backCover',
} as const
const texts = bookshelf.icons
</script>

<template>
  <ul v-if="icons.length > 0" class="book-icons" role="list">
    <li v-for="icon in icons" :key="icon.kind">
      <IconButton
        :label="texts.open(texts[icon.kind], title)"
        :tooltip="texts[icon.kind]"
        @click="emit('choose', icon.kind)"
      >
        <span v-if="icon.kind === 'companionNotes'" class="and" aria-hidden="true">&amp;</span>
        <AppIcon v-else :name="PICTURES[icon.kind]" />
        <small v-if="'count' in icon">{{ icon.count }}</small>
      </IconButton>
    </li>
  </ul>
</template>

<style scoped>
.book-icons {
  display: flex;
  flex-wrap: wrap;
  margin: 0 calc(-1 * var(--space-10));
  padding: 0;
  list-style: none;
}

.icon-button {
  display: flex;
  justify-content: center;
  gap: 2px;
  width: auto;
  min-width: 40px;
}

.icon-button:hover {
  color: var(--selected);
}

.and {
  font: var(--text-panel-title);
}
</style>
