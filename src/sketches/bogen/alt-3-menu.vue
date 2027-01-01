<script setup lang="ts">
// A calm list of the parts. Pressing one opens it alone, with the title of the book still on top.
import { ref } from 'vue'
import { book, parts } from './dele'

const shown = ref<(typeof parts)[number]>()
</script>

<template>
  <div class="screen">
    <div class="top">
      <button type="button" aria-label="Tilbage" @click="shown = undefined">←</button>
      <div>
        <h2>{{ shown ? shown.name : book.title }}</h2>
        <p class="quiet">{{ shown ? book.title : book.author }}</p>
      </div>
      <button v-if="shown" type="button" class="save" @click="shown = undefined">Gem</button>
    </div>

    <div v-if="shown" class="fields">
      <label v-for="field in shown.fields" :key="field">{{ field }}<input /></label>
    </div>
    <ul v-else>
      <li v-for="part in parts" :key="part.name">
        <button type="button" @click="shown = part">
          <span>
            <strong>{{ part.name }}</strong>
            <span class="quiet">{{ part.says }}</span>
          </span>
          <span>›</span>
        </button>
      </li>
    </ul>
  </div>
</template>

<style scoped src="./dele.css"></style>
<style scoped>
ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

li {
  border-top: 1px solid var(--line);
}

li button {
  display: flex;
  justify-content: space-between;
  align-items: center;
  width: 100%;
  min-height: 68px;
  padding: 0;
}

li button > span:first-child {
  display: grid;
  gap: 2px;
}

strong {
  font: 600 18px var(--font-title);
}
</style>
