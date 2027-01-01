<script setup lang="ts">
import { computed, ref } from 'vue'
import type { BookIcon } from '../../logic/bookIcons'
import { changesToSave, findProblems, newDraft } from '../../logic/bookForm'
import { readingLines } from '../../logic/bookView'
import { progressPercent } from '../../logic/shelf'
import OptionToggle from '../atoms/OptionToggle.vue'
import StarRating from '../atoms/StarRating.vue'
import TextField from '../atoms/TextField.vue'
import { formatDate } from '../../logic/dates'
import type { StoredBook } from '../../logic/types'
import { bookForm } from '../../texts/bookForm'
import { bookshelf } from '../../texts/bookshelf'
import { rating as ratingTexts } from '../../texts/rating'
import AppButton from '../atoms/AppButton.vue'
import AppIcon from '../atoms/AppIcon.vue'
import IconButton from '../atoms/IconButton.vue'
import BackCover from '../molecules/BackCover.vue'
import BookCover from '../molecules/BookCover.vue'
import BookIcons from '../molecules/BookIcons.vue'

// One view is for one book. Give it a new key for another.
const props = defineProps<{
  book: StoredBook
  icons: readonly BookIcon[]
  /** Open it with the back first. */
  isTurned?: boolean
}>()
const emit = defineEmits<{
  toggleFavorite: []
  showAuthor: [name: string]
  showClub: []
  showIcon: [kind: BookIcon['kind']]
  writeSummary: []
  readAgain: []
  /** Stars and page, which are filled in here while she reads. Only what is different. */
  change: [changes: Partial<StoredBook>]
  finish: []
  showEverything: []
}>()

const isReading = computed(() => props.book.status === 'reading')
const percent = computed(() => progressPercent(props.book))
/** As written in the form, so the same numbers are wrong in both places. */
const page = ref(String(props.book.currentPage ?? ''))
const pageError = ref('')
function write(field: 'currentPage' | 'rating', value: string | number) {
  const draft = newDraft(props.book, '')
  const written = { ...draft, values: { ...draft.values, [field]: value } }
  const problem = field === 'currentPage' ? findProblems(written, '').currentPage : undefined
  pageError.value = problem ? bookForm.problem(bookForm.currentPage, problem) : ''
  if (!problem) emit('change', changesToSave(written, props.book))
}

const texts = bookshelf.view
const turned = ref(props.isTurned)
const turn = () => (turned.value = !turned.value)
const lines = computed(() => readingLines(props.book).map(({ kind, date }) => texts[kind](formatDate(date))))
/** The back is turned to with a button of its own here. */
const others = computed(() => props.icons.filter(({ kind }) => kind !== 'back'))
</script>

<template>
  <div class="book-view">
    <div class="object">
      <div class="sides" :class="{ turned }">
        <div class="front" :inert="turned || undefined" :aria-hidden="turned || undefined">
          <!-- The stars stand beside the book here, so not on it too. -->
          <BookCover
            :book="book"
            class="large"
            @open="turn"
            @toggle-favorite="emit('toggleFavorite')"
            @show-club="emit('showClub')"
          />
        </div>
        <div class="behind" :inert="!turned || undefined" :aria-hidden="!turned || undefined">
          <BackCover :book="book" @turn="turn" @write-summary="emit('writeSummary')" />
        </div>
      </div>
    </div>

    <div class="about">
      <p v-if="book.rating && !isReading" class="stars" role="img" :aria-label="ratingTexts.outOfFive(book.rating)">
        {{ '★'.repeat(book.rating) }}<span>{{ '★'.repeat(5 - book.rating) }}</span>
      </p>
      <h3>{{ book.title }}</h3>
      <button
        v-if="book.author"
        type="button"
        class="author"
        :aria-label="bookshelf.filtered.author(book.author)"
        @click="emit('showAuthor', book.author)"
      >
        {{ book.author }}
      </button>
      <div v-for="(line, index) in lines" :key="index" class="line">{{ line }}</div>
      <div class="icons">
        <BookIcons :title="book.title" :icons="others" @choose="emit('showIcon', $event)" />
        <IconButton :label="texts.turn" :pressed="turned" @click="turn"><AppIcon name="backCover" /></IconButton>
      </div>
      <AppButton v-if="book.status === 'read'" variant="ghost" @click="emit('readAgain')">
        <AppIcon name="restart" />{{ bookForm.readAgain }}
      </AppButton>
      <div v-if="isReading" class="reading">
        <div class="judged">
          <StarRating
            :model-value="book.rating ?? 0"
            :label="bookForm.rating"
            @update:model-value="write('rating', $event)"
          />
          <OptionToggle
            :model-value="book.isFavorite ?? false"
            :label="bookForm.favorite"
            @update:model-value="emit('toggleFavorite')"
          >
            <template #icon="{ checked: isOn }"><AppIcon name="heart" :filled="isOn" /></template>
          </OptionToggle>
        </div>
        <template v-if="percent !== null">
          <div
            class="progress"
            role="progressbar"
            :aria-valuenow="percent"
            aria-valuemin="0"
            aria-valuemax="100"
            :aria-label="bookshelf.book.progress(percent)"
          >
            <div class="done" :style="{ width: `${percent}%` }" />
          </div>
          <div class="line">{{ bookshelf.book.page(book.currentPage ?? 0, book.pages ?? 0) }}</div>
        </template>
        <TextField
          v-if="!book.isAudiobook"
          v-model="page"
          class="page"
          :label="bookForm.currentPage"
          :error="pageError"
          inputmode="numeric"
          autocomplete="off"
          @change="write('currentPage', page)"
        />
        <div class="answers">
          <AppButton variant="primary" @click="emit('finish')">{{ texts.finish }}</AppButton>
          <AppButton variant="ghost" @click="emit('showEverything')">
            <AppIcon name="edit" />{{ texts.everything }}
          </AppButton>
        </div>
      </div>
      <div class="more"><slot /></div>
    </div>
  </div>
</template>

<style scoped>
/* Here each icon has a ring of its own, and on the shelf none of them has. */
.icons :deep(.book-icons) {
  gap: var(--space-8);
  margin: 0;
}

.icons :deep(.icon-button) {
  min-width: 44px;
  height: 44px;
  padding: 0 var(--space-10);
  border: 1.5px solid var(--line);
  border-radius: var(--radius-pill);
  background: var(--card);
}

.reading {
  display: grid;
  gap: var(--space-14);
  justify-items: center;
  width: 100%;
}

.judged,
.answers {
  display: flex;
  flex-wrap: wrap;
  align-items: stretch;
  justify-content: center;
  gap: var(--space-8);
}

/* The stars take the width, and the heart's box stands beside them. */
.judged {
  flex-wrap: nowrap;
  width: 100%;
}

.judged > :first-child {
  flex: 1;
  min-width: 0;
}

.judged :deep(.option) {
  flex: none;
  white-space: nowrap;
  flex-direction: column;
  justify-content: center;
  gap: var(--space-4);
  padding: var(--space-8) var(--space-4);
  font-size: 12px;
}

.progress {
  width: 100%;
  height: 8px;
  overflow: hidden;
  border-radius: var(--radius-pill);
  background: var(--line);
}

.done {
  height: 100%;
  background: var(--accent);
}

.book-view {
  display: grid;
  gap: var(--space-24);
  justify-items: center;
}

.object {
  width: min(300px, 100%);
  perspective: 1200px;
}

.sides {
  position: relative;
  transform-style: preserve-3d;
}

.turned {
  transform: rotateY(180deg);
}

.front,
.behind {
  backface-visibility: hidden;
}

.large :deep(.stars) {
  display: none;
}

.behind {
  position: absolute;
  inset: 0;
  transform: rotateY(180deg);
}

.about {
  justify-self: stretch;
  min-width: 0;
}

.more {
  margin-top: var(--space-24);
}

.stars {
  margin: 0;
  color: var(--selected);
  font-size: 21px;
  letter-spacing: 2px;
}

.stars span {
  color: var(--line);
}

h3 {
  margin: var(--space-4) 0;
  font: var(--text-number-large);
  overflow-wrap: anywhere;
}

.author {
  display: block;
  min-height: 36px;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  text-align: left;
  cursor: pointer;
}

.author:hover {
  color: var(--selected);
}

.line {
  color: var(--muted);
}

.icons {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-10);
  margin: var(--space-12) 0;
}

@media (min-width: 700px) {
  .book-view {
    grid-template-columns: 300px minmax(0, 1fr);
    gap: var(--space-24) 40px;
    align-items: center;
  }
}

@media (prefers-reduced-motion: no-preference) {
  .sides {
    transition: transform var(--motion-turn) cubic-bezier(0.45, 0.05, 0.3, 1);
  }
}
</style>
