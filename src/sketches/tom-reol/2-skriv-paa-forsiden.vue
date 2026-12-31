<script setup lang="ts">
import { ref } from 'vue'
const title = ref('')
const author = ref('')
const said = ref('')
</script>

<template>
  <div class="page">
    <header>Læsel</header>
    <main>
      <div class="art">
        <img src="/highfive-aesel.svg" alt="" />
        <div class="book">
          <textarea v-model="title" rows="2" placeholder="Hvad læser du?" aria-label="Titel" />
          <input v-model="author" placeholder="Forfatter" aria-label="Forfatter" />
        </div>
      </div>
      <div class="words">
        <h1>Skriv på forsiden</h1>
        <p>Din første bog bliver tegnet, mens du skriver.</p>
        <button type="button" class="go" @click="said = title ? `${title} står nu på hylden.` : 'Skriv en titel på forsiden.'">
          Sæt den på hylden
        </button>
        <button type="button" class="quiet" @click="said = 'Her kommer introen.'">Vis mig rundt</button>
        <p role="status">{{ said }}</p>
      </div>
    </main>
  </div>
</template>

<style scoped>
header { background: #4a1f3d; color: #fbeff4; font: 600 36px var(--font-title); padding: 20px; }
main { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 32px; padding: 24px 20px 40px; }
.art { position: relative; width: 250px; padding-top: 130px; }
/* Only his head is seen, peeping over the book. */
img { position: absolute; top: 0; left: 0; width: 100%; height: 190px; object-fit: cover; object-position: top; }
.book { position: relative; display: flex; flex-direction: column; gap: 10px; width: 220px; height: 330px; margin: 0 auto; padding: 24px 18px 0 30px; border-radius: 3px 10px 10px 3px; background: linear-gradient(90deg, #cda447 0 8px, #f0d384 8px 12px, #e8c15a 22px); box-shadow: 0 14px 28px rgba(40, 10, 30, 0.25); }
textarea, input { width: 100%; border: 0; background: none; color: #3b2a12; resize: none; }
textarea { font: 600 28px/1.15 var(--font-title); }
input { min-height: 40px; font: 16px var(--font-text); }
::placeholder { color: #7a5c24; }
.words { display: flex; flex-direction: column; align-items: center; gap: 14px; max-width: 320px; text-align: center; }
h1, p { margin: 0; }
h1 { font-family: var(--font-title); }
p { color: var(--muted); }
button { min-height: 48px; border: 0; border-radius: 999px; font: 600 17px var(--font-text); cursor: pointer; }
.go { padding: 0 28px; background: var(--accent); color: #1d1520; }
.quiet { background: none; color: var(--muted); text-decoration: underline; }
</style>
