<script setup lang="ts">
import BookCover from '../../components/molecules/BookCover.vue'
import { books } from '../../dev/books'

const shown = books.filter((book) => book.status === 'read').slice(0, 4)
const POINTS = [
  { title: 'Reolen', text: 'Alt, du har læst, står samlet. År for år.' },
  { title: 'Æselører', text: 'Gem citater, noter og personer fra bogen.' },
  { title: 'Bogholderi', text: 'Se sider, måneder, lande og dit eget mål.' },
]
</script>

<template>
  <div>
    <header>
      <h1>Læsel</h1>
      <p>Hold styr på det, du læser.</p>
      <ul class="shelf">
        <li v-for="book in shown" :key="book.id"><BookCover :book="book" /></li>
      </ul>
      <div class="board" />
    </header>
    <main>
      <ul class="points">
        <li v-for="point in POINTS" :key="point.title">
          <h2>{{ point.title }}</h2>
          <p>{{ point.text }}</p>
        </li>
      </ul>
      <button type="button">Log ind eller opret din reol</button>
    </main>
  </div>
</template>

<style scoped>
header {
  padding: 40px max(5vw, 16px);
  background: var(--plum);
  color: #fbeff4;
}

h1,
h2 {
  margin: 0;
  font-family: var(--font-title);
}

h1 {
  font-size: 56px;
}

ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

.shelf {
  display: flex;
  gap: 16px;
  margin-top: 28px;
}

.shelf li {
  width: 120px;
  min-width: 0;
}

.board {
  height: 14px;
  background: #2a0f22;
  border-top: 3px solid #6e3359;
}

main {
  display: grid;
  gap: 28px;
  justify-items: center;
  padding: 32px max(5vw, 16px);
}

.points {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 16px;
  width: 100%;
}

.points li {
  padding: 20px;
  border-radius: 16px;
  background: var(--card);
}

.points p {
  margin: 8px 0 0;
  color: var(--muted);
}

button {
  min-height: 48px;
  padding: 0 32px;
  border: 0;
  border-radius: 999px;
  background: var(--accent);
  color: #1d1520;
  font: 600 17px var(--font-text);
  cursor: pointer;
}
</style>
