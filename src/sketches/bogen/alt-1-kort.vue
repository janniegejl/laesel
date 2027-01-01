<script setup lang="ts">
// Every part is a card of its own. One is open at a time.
import { ref } from 'vue'
import { book, parts } from './dele'

const open = ref('')
</script>

<template>
  <div class="screen">
    <div class="top">
      <span>←</span>
      <div>
        <h2>{{ book.title }}</h2>
        <p class="quiet">{{ book.author }}</p>
      </div>
      <button type="button" class="save">Gem</button>
    </div>

    <section v-for="part in parts" :key="part.name" :class="{ open: open === part.name }">
      <button type="button" class="head" @click="open = open === part.name ? '' : part.name">
        <span>
          <strong>{{ part.name }}</strong>
          <span class="quiet">{{ part.says }}</span>
        </span>
        <span>{{ open === part.name ? '–' : '+' }}</span>
      </button>
      <div v-if="open === part.name" class="fields">
        <label v-for="field in part.fields" :key="field">{{ field }}<input /></label>
      </div>
    </section>
  </div>
</template>

<style scoped src="./dele.css"></style>
<style scoped>
section {
  padding: 6px 16px;
  border-radius: var(--radius-card);
  background: var(--card);
}

section.open {
  padding-bottom: 16px;
  outline: 2px solid var(--accent);
}

.head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  width: 100%;
  min-height: 60px;
  padding: 0;
}

.head > span:first-child {
  display: grid;
}

strong {
  font: 600 18px var(--font-title);
}
</style>
