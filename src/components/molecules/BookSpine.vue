<script setup lang="ts">
import { computed } from 'vue'
import { isSlimBook, spineLook, spineSize } from '../../logic/covers'
import type { Reading } from '../../logic/years'
import { bookshelf as texts } from '../../texts/bookshelf'
import AppIcon from '../atoms/AppIcon.vue'

const props = defineProps<{ book: Reading }>()
/** Only the id: a reading is a display copy, so look the stored book up before saving. */
const emit = defineEmits<{ open: [id: string] }>()

const look = computed(() => spineLook(props.book))
const shape = computed(() => {
  const { height, width } = spineSize(props.book)
  return {
    height: `${height}px`,
    width: `${width}px`,
    '--spine-background': look.value.background,
    '--spine-text': look.value.text,
    '--spine-stripe': look.value.motifColor,
  }
})
const isReread = computed(() => props.book.rereadNumber > 0)
const readAloud = computed(() => {
  const { title, author = '', status, isFavorite } = props.book
  return [
    texts.book.by(title, author),
    texts.status[status],
    isFavorite && texts.book.favorite,
    isReread.value && texts.book.reread,
  ]
    .filter(Boolean)
    .join(', ')
})
const kinds = computed(() => ({
  slim: isSlimBook(props.book),
  favorite: props.book.isFavorite,
  reread: isReread.value,
}))
</script>

<template>
  <button
    type="button"
    class="book-spine"
    :class="{ slim: kinds.slim }"
    :title="book.title"
    :aria-label="readAloud"
    @click="emit('open', book.id)"
  >
    <span class="spine" :class="[`stripes-${look.variant % 3}`, kinds]" :style="shape">
      <span class="title">{{ book.title }}</span>
      <AppIcon v-if="book.isFavorite" name="heart" class="heart" />
      <AppIcon v-if="isReread" name="restart" class="again" />
    </span>
  </button>
</template>

<style scoped>
.book-spine {
  position: relative;
  display: block;
  flex: none;
  padding: 0;
  border: 0;
  border-radius: 4px 4px 0 0;
  background: none;
}

/* A slim spine is only 16 pixels wide, so the space on both sides of it (5 pixels on the shelf) opens it too. Never
   more: then a click on the edge of one book would open another. */
.slim::before {
  content: '';
  position: absolute;
  inset: 0 -5px;
}

/* The title runs from the top downwards, as on the books on her own shelf. */
.spine {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: flex-start;
  padding: 22px 0 26px;
  border-radius: 4px 4px 0 0;
  background: var(--spine-background);
  color: var(--spine-text);
  font: var(--text-spine);
  line-height: normal;
  white-space: nowrap;
  writing-mode: vertical-rl;
  overflow: hidden;
}

/* Mirrored, so the light falls on the left side of the spine. */
.spine::before {
  content: '';
  position: absolute;
  inset: 0;
  background: var(--spine-shade);
  transform: scaleX(-1);
}

.spine::after {
  content: '';
  position: absolute;
  top: 9px;
  right: 0;
  left: 0;
  height: 7px;
  background: var(--spine-stripe);
}

.stripes-1::after {
  height: 3px;
  box-shadow: 0 5px 0 var(--spine-stripe);
}

.stripes-2::after {
  top: auto;
  bottom: 10px;
  height: 9px;
}

.title {
  max-height: 100%;
  text-overflow: ellipsis;
  overflow: hidden;
}

.heart,
.again {
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
}

.heart {
  --icon-size: 18px;

  bottom: 8px;
  fill: currentColor;
  stroke: none;
}

.again {
  --icon-size: 16px;
  --icon-stroke: 2.6;

  bottom: 9px;
}

.spine:is(.favorite, .reread) {
  padding-bottom: 34px;
}

.favorite .again {
  bottom: 31px;
}

.favorite.reread {
  padding-bottom: 55px;
}

.stripes-2 .heart {
  bottom: 25px;
}

.stripes-2 .again {
  bottom: 26px;
}

.stripes-2.favorite .again {
  bottom: 48px;
}

.stripes-2:is(.favorite, .reread) {
  padding-bottom: 49px;
}

.stripes-2.favorite.reread {
  padding-bottom: 71px;
}

.spine.slim {
  padding: 16px 0 18px;
  border-radius: 2px 2px 0 0;
  font-size: 10.5px;
}

.slim.spine::after {
  top: 6px;
  height: 4px;
}

.slim.stripes-1::after {
  height: 2px;
  box-shadow: 0 4px 0 var(--spine-stripe);
}

.slim.stripes-2::after {
  top: auto;
  bottom: 7px;
  height: 5px;
}

.slim .heart,
.slim .again {
  --icon-size: 10px;
}

.slim .again {
  bottom: 8px;
}

.slim.stripes-2 .again {
  bottom: 18px;
}

/* There is only room for one mark. */
.slim.favorite .again {
  display: none;
}

.slim.spine:is(.favorite, .reread) {
  padding-bottom: 24px;
}

.slim.stripes-2:is(.favorite, .reread) {
  padding-bottom: 36px;
}
</style>
