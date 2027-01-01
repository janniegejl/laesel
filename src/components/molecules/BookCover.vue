<script setup lang="ts">
import { computed } from 'vue'
import { coverLook, coverTitleSize } from '../../logic/covers'
import type { Book } from '../../logic/types'
import { bookshelf as texts } from '../../texts/bookshelf'
import { rating } from '../../texts/rating'
import AppIcon from '../atoms/AppIcon.vue'
import CornerRibbon from '../atoms/CornerRibbon.vue'
import CoverMotif from '../atoms/CoverMotif.vue'
import IconButton from '../atoms/IconButton.vue'

const props = defineProps<{
  book: Book
  /** Says with a ribbon that the book is being read. Leave it out where the place itself says so. */
  showReading?: boolean
  /** The ribbon of the book club leads to its books. On their own page it is not shown at all. */
  club?: 'link' | 'hidden'
  /** Where the heart stands beside the book instead. */
  hideHeart?: boolean
}>()
/** Only the id: the book here may be a display copy of one reading, so look the stored one up before saving. */
const emit = defineEmits<{ open: [id: string]; toggleFavorite: [id: string]; showClub: [] }>()

const STARS = 5

const look = computed(() => coverLook(props.book))
const colors = computed(() => ({
  '--cover-background': look.value.background,
  '--cover-text': look.value.text,
  '--title-size': `${coverTitleSize(props.book.title)}cqi`,
}))

/** Her own picture has the title on it, so nothing is drawn or written over it. */
const photo = computed(() => props.book.coverPhoto ?? '')

const stars = computed(() => props.book.rating ?? 0)
const readAloud = computed(() => {
  const { title, author = '', isAudiobook } = props.book
  return [
    texts.book.open(texts.book.by(title, author)),
    stars.value > 0 && rating.outOfFive(stars.value),
    isAudiobook && texts.book.audiobook,
  ]
    .filter(Boolean)
    .join(', ')
})

const ribbon = computed(() => {
  const { status, isBookClub } = props.book
  if (isBookClub && props.club !== 'hidden') return status === 'reading' ? 'both' : 'club'
  return props.showReading && status === 'reading' ? 'reading' : null
})
/** A book that is only wished for has not been read, so it cannot be given a heart. One it has can be taken away. */
const hasHeart = computed(() => props.book.status !== 'want' || props.book.isFavorite)
</script>

<!-- As wide as the element around it. The heart is a button of its own, so it can be given without opening the book. -->
<template>
  <div class="book-cover">
    <!-- The id is for the page, which gives the keyboard back to a book that is restored. -->
    <button
      type="button"
      class="cover"
      :style="colors"
      :title="book.title"
      :data-book="book.id || undefined"
      @click="emit('open', book.id)"
    >
      <img v-if="photo" :src="photo" alt="" class="photo" />
      <CoverMotif v-else :name="look.motif" :color="look.motifColor" class="drawing" />
      <!-- Not an aria-label: that would have to repeat what is on the cover word for word. -->
      <span class="read-aloud">{{ readAloud }}</span>
      <span v-if="!photo" class="words" aria-hidden="true">
        <span class="title">{{ book.title }}</span>
        <span v-if="book.author" class="author">{{ book.author }}</span>
      </span>
      <span class="marks" aria-hidden="true">
        <span v-if="stars > 0" class="stars"
          >{{ '★'.repeat(stars) }}<span class="missing">{{ '★'.repeat(STARS - stars) }}</span></span
        >
        <AppIcon v-if="book.isAudiobook" name="audiobook" class="audiobook" />
      </span>
    </button>
    <CornerRibbon
      v-if="ribbon"
      :kind="ribbon"
      :label="texts.ribbon[ribbon]"
      :action-label="club === 'link' && ribbon !== 'reading' ? texts.filtered.showClub : undefined"
      class="ribbon"
      @click="emit('showClub')"
    />
    <IconButton
      v-if="hasHeart && !hideHeart"
      class="heart"
      :class="{ given: book.isFavorite }"
      :label="texts.book.heart(book.title)"
      :tooltip="book.isFavorite ? texts.book.removeHeart : texts.book.giveHeart"
      :pressed="book.isFavorite ?? false"
      @click="emit('toggleFavorite', book.id)"
    >
      <AppIcon name="heart" :filled="book.isFavorite" />
    </IconButton>
  </div>
</template>

<style scoped>
/* Everything on the cover is measured in cqi, which is one percent of its width. */
.book-cover {
  position: relative;
  z-index: 1;
  container-type: inline-size;
}

.cover {
  position: relative;
  display: block;
  container-type: inline-size;
  width: 100%;
  aspect-ratio: 2 / 3;
  padding: 0;
  border: 0;
  border-radius: 3px var(--radius-book) var(--radius-book) 3px;
  background: var(--cover-background);
  box-shadow: var(--shadow-book);
  color: var(--cover-text);
  text-align: left;
  overflow: hidden;
}

.cover::after {
  content: '';
  position: absolute;
  inset: 0;
  background: var(--cover-shade);
}

.cover,
.ribbon,
.book-cover .heart {
  transition: transform 0.18s;
}

/* The book is lifted a little, with everything on it. */
@media (prefers-reduced-motion: no-preference) {
  .book-cover:hover :is(.cover, .ribbon, .heart) {
    transform: translateY(-6px);
  }
}

/* Only for screen readers. */
.read-aloud {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.drawing,
.photo {
  position: absolute;
  inset: 0;
}

.photo {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.words {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  gap: 4cqi;
  padding: 11cqi 9cqi 0 14cqi;
}

.title,
.author {
  display: -webkit-box;
  flex: none;
  -webkit-box-orient: vertical;
  overflow: hidden;
  overflow-wrap: anywhere;
}

.title {
  margin-bottom: -0.18em;
  padding-bottom: 0.18em;
  font-family: var(--font-title);
  font-size: var(--title-size);
  font-weight: 600;
  line-height: 1.06;
  hyphens: auto;
  -webkit-line-clamp: 6;
}

.author {
  font-size: max(12px, 6.6cqi);
  font-weight: 500;
  line-height: 1.25;
  -webkit-line-clamp: 3;
}

/* Small pieces of paper, which are light in both themes. */
.marks,
.book-cover .heart {
  color-scheme: light;
}

.marks {
  position: absolute;
  bottom: 6cqi;
  left: 11%;
  display: flex;
  flex-direction: column-reverse;
  align-items: flex-start;
  gap: 4cqi;
  font-size: 8.6cqi;
  line-height: 1;
}

.stars {
  padding: 3.4cqi 4cqi;
  border-radius: 2.6cqi;
  background: var(--paper);
  box-shadow: var(--shadow-badge);
  color: var(--paper-star);
}

.missing {
  color: var(--star-empty);
}

.audiobook,
.heart :deep(.icon) {
  width: 22cqi;
  height: 22cqi;
  padding: 4cqi;
  border-radius: 50%;
  background: var(--paper);
  box-shadow: var(--shadow-badge);
}

.audiobook {
  color: var(--plum-fixed);
}

.book-cover .heart {
  --icon-stroke: 2;

  position: absolute;
  z-index: 2;
  right: 0;
  bottom: 0;
  width: max(44px, 33cqi);
  height: max(44px, 33cqi);
  padding: 0 5cqi 5cqi 0;
  color: var(--muted);
  place-items: end;
}

.book-cover .heart:hover {
  color: var(--selected);
}

/* With a mouse, a heart that is not given waits until the book is pointed at. */
@media (hover: hover) {
  .heart:not(.given) {
    opacity: 0;
  }

  .book-cover:hover .heart,
  .heart:focus-visible {
    opacity: 1;
  }
}
</style>
