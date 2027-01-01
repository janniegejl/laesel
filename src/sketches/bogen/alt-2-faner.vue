<script setup lang="ts">
// Tabs under the title. Only one part is on the screen, and nothing runs on below it.
import { ref } from 'vue'
import { book, parts } from './dele'

const shown = ref<(typeof parts)[number]>(parts[0])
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

    <nav>
      <button
        v-for="part in parts"
        :key="part.name"
        type="button"
        :class="{ on: shown.name === part.name }"
        @click="shown = part"
      >
        {{ part.short }}
      </button>
    </nav>

    <h3>{{ shown.name }}</h3>
    <div class="fields">
      <label v-for="field in shown.fields" :key="field">{{ field }}<input /></label>
    </div>
  </div>
</template>

<style scoped src="./dele.css"></style>
<style scoped>
nav {
  display: flex;
  justify-content: space-between;
  border-bottom: 1px solid var(--line);
}

nav button {
  padding: 0 4px;
  border-bottom: 3px solid transparent;
  color: var(--muted);
  font-size: 13px;
}

nav button.on {
  border-color: var(--accent);
  color: var(--ink);
  font-weight: 600;
}

h3 {
  margin: 4px 0 0;
  font: 600 18px var(--font-title);
}
</style>
