<script setup lang="ts">
import { computed, ref } from 'vue'

const pages = [
  {
    picture: '/aeslet-boeger.svg',
    title: 'Hej, det er Læsel',
    text: 'Din læsedagbog. Æslet bærer bøgerne.',
  },
  {
    picture: '/sidespring/01.svg',
    title: 'Din reol',
    text: 'Alt, du har læst, står samlet. År for år.',
  },
  {
    picture: '/sidespring/07.svg',
    title: 'Fold et æseløre',
    text: 'Gem den sætning, du ikke vil glemme.',
  },
  {
    picture: '/aeslet-sover.svg',
    title: 'Klar?',
    text: 'Stil din første bog på reolen.',
  },
]
const at = ref(0)
const page = computed(() => pages[at.value] ?? pages[0])
const isLast = computed(() => at.value === pages.length - 1)
const said = ref('')

function onward() {
  if (isLast.value) said.value = 'Her opretter man sig.'
  else at.value += 1
}
</script>

<template>
  <div class="page">
    <div class="book">
      <img :src="page?.picture" alt="" />
      <h1>{{ page?.title }}</h1>
      <p>{{ page?.text }}</p>
    </div>
    <div class="dots">
      <button
        v-for="(entry, index) in pages"
        :key="entry.title"
        type="button"
        :class="{ here: index === at }"
        :aria-label="'Side ' + (index + 1)"
        @click="at = index"
      />
    </div>
    <button type="button" class="go" @click="onward">{{ isLast ? 'Lav din reol' : 'Videre' }}</button>
    <button type="button" class="quiet" @click="said = 'Her logger man ind.'">
      Jeg har allerede en reol
    </button>
    <p role="status">{{ said }}</p>
  </div>
</template>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  max-width: 420px;
  margin: 0 auto;
  padding: 32px 20px;
  text-align: center;
}

.book {
  display: grid;
  align-content: start;
  justify-items: center;
  gap: 12px;
  width: 100%;
  min-height: 420px;
  padding: 32px 28px;
  border-radius: var(--radius-card);
  background: var(--card);
}

img {
  width: 220px;
  height: 220px;
  object-fit: contain;
}

h1 {
  margin: 0;
  font-family: var(--font-title);
  font-size: 28px;
}

p {
  margin: 0;
  color: var(--muted);
}

.dots {
  display: flex;
  gap: 4px;
}

.dots button {
  width: 24px;
  height: 24px;
  border: 8px solid transparent;
  border-radius: 50%;
  background: var(--line) padding-box;
  cursor: pointer;
}

.dots .here {
  background-color: var(--accent);
}

.go,
.quiet {
  min-height: 48px;
  border: 0;
  border-radius: 999px;
  font: 600 17px var(--font-text);
  cursor: pointer;
}

.go {
  padding: 0 40px;
  background: var(--accent);
  color: #1d1520;
}

.quiet {
  background: none;
  color: var(--ink);
  text-decoration: underline;
}
</style>
