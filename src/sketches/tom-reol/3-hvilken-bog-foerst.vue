<script setup lang="ts">
import { ref } from 'vue'
const said = ref('')
const CHOICES = [
  { text: 'Den, jeg læser lige nu', color: '#ff7a3d' },
  { text: 'Den, jeg sidst læste', color: '#1f5c57' },
  { text: 'Den, jeg gerne vil læse', color: '#e8c15a' },
]
</script>

<template>
  <div class="page">
    <header>Læsel</header>
    <main>
      <img src="/aeslet-boeger.svg" alt="Æslet med en stak bøger" />
      <div class="words">
        <h1>Hvilken bog skal stå først?</h1>
        <button v-for="choice in CHOICES" :key="choice.text" type="button" class="choice" @click="said = `Her åbner Tilføj bog: ${choice.text}.`">
          <i :style="{ background: choice.color }" />
          {{ choice.text }}
          <span aria-hidden="true">›</span>
        </button>
        <button type="button" class="quiet" @click="said = 'Her kommer introen.'">Vis mig rundt</button>
        <p role="status">{{ said }}</p>
      </div>
    </main>
  </div>
</template>

<style scoped>
header { background: #4a1f3d; color: #fbeff4; font: 600 36px var(--font-title); padding: 20px; }
main { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 32px; padding: 32px 20px; }
img { width: 190px; }
.words { display: flex; flex-direction: column; gap: 12px; width: min(100%, 360px); }
h1 { margin: 0 0 8px; font-family: var(--font-title); text-align: center; }
button { min-height: 48px; font: 500 17px var(--font-text); cursor: pointer; }
.choice { display: flex; align-items: center; gap: 16px; padding: 12px 18px; border: 1.5px solid var(--line); border-radius: 16px; background: var(--card); color: var(--ink); text-align: left; transition: translate 0.15s; }
.choice:hover { translate: 0 -2px; }
i { width: 26px; height: 40px; border-radius: 2px 5px 5px 2px; }
.choice span { margin-left: auto; color: var(--hover); font-size: 26px; }
.quiet { border: 0; background: none; color: var(--muted); text-decoration: underline; }
p { margin: 0; color: var(--muted); text-align: center; }
</style>
