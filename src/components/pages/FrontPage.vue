<script setup lang="ts">
// What Læsel is, for someone who is not signed in yet.
import { useRouter } from 'vue-router'
import { isFeatureOn } from '../../data/environment'
import { SIGN_IN } from '../../logic/signInPath'
import { welcome as texts } from '../../texts/welcome'
import AppButton from '../atoms/AppButton.vue'
import BookCover from '../molecules/BookCover.vue'
import PageLayout from '../templates/PageLayout.vue'

const router = useRouter()

/** Only what the app has is promised. */
const points = [
  texts.points.shelf,
  ...(isFeatureOn('dogEars') ? [texts.points.dogEars] : []),
  ...(isFeatureOn('bookkeeping') ? [texts.points.bookkeeping] : []),
]
// Wished for, so no heart invites a press that does nothing.
const books = texts.books.map((book) => ({ ...book, status: 'want' as const }))
</script>

<template>
  <PageLayout :title="texts.title" is-title-hidden>
    <!-- Only to be looked at: nobody's books. -->
    <template #shelf>
      <ul class="shelf" inert aria-hidden="true">
        <li v-for="book in books" :key="book.id"><BookCover :book="book" /></li>
      </ul>
    </template>
    <div class="front-page">
      <ul class="points" role="list">
        <li v-for="point in points" :key="point.title">
          <h3>{{ point.title }}</h3>
          <p>{{ point.text }}</p>
        </li>
      </ul>
      <AppButton variant="primary" @click="router.push(SIGN_IN)">{{ texts.enter }}</AppButton>
    </div>
  </PageLayout>
</template>

<style scoped>
ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

.shelf {
  display: flex;
  gap: var(--space-16);
}

.shelf li {
  width: 120px;
}

.front-page {
  display: grid;
  justify-items: center;
  gap: var(--space-24);
}

.points {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: var(--space-16);
  width: 100%;
}

.points li {
  padding: var(--space-18) var(--space-20);
  border-radius: var(--radius-card);
  background: var(--card);
}

h3 {
  margin: 0;
  font: var(--text-panel-title);
}

p {
  margin: var(--space-8) 0 0;
  color: var(--muted);
}
</style>
