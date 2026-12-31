<script setup lang="ts">
import { ref } from 'vue'
import donkey from './vinker.gif'

const open = ref(false)
const hello = ref(false)
</script>

<template>
  <div class="page">
    <div class="row">
      <div class="card">
        <h1>Læsel</h1>
        <button type="button" class="go" @click="hello = true">Fortsæt med Google</button>
        <button type="button" class="google" @click="hello = true">Fortsæt med Apple</button>
        <button v-if="!open" type="button" class="google" @click="open = true">Brug e-mail</button>
        <form v-else class="card" @submit.prevent="hello = true">
          <label>E-mail<input type="email" /></label>
          <label>Adgangskode<input type="password" /></label>
          <button type="submit" class="google">Log ind</button>
          <div class="links">
            <button type="button">Glemt adgangskode?</button>
            <button type="button">Opret bruger</button>
          </div>
        </form>
      </div>
      <div class="hello" aria-live="polite">
        <template v-if="hello">
          <p class="bubble">Hej! Godt at se dig.</p>
          <img :src="donkey" alt="Æslet vinker" />
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.page { display: grid; place-items: center; min-height: 100vh; padding: 24px 16px; background: var(--bg); }
.row { position: relative; display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 24px; }
.card { display: flex; flex-direction: column; gap: 14px; width: min(340px, 100%); }
h1 { margin: 0 0 8px; font: 600 48px var(--font-title); text-align: center; }
label { display: grid; gap: 4px; font-weight: 500; font-size: 14px; }
input { min-height: 48px; padding: 0 14px; border: 1.5px solid var(--line); border-radius: 12px; background: var(--card); color: var(--ink); font: 16px var(--font-text); }
.go, .google { min-height: 48px; border-radius: 999px; font: 600 17px var(--font-text); cursor: pointer; }
.go { border: 0; background: var(--accent); color: #1d1520; }
.google { border: 1.5px solid var(--line); background: var(--card); color: var(--ink); }
.links { display: flex; justify-content: space-between; }
.links button { border: 0; background: none; color: var(--muted); font: 15px var(--font-text); text-decoration: underline; cursor: pointer; min-height: 44px; }
.hello { display: flex; flex-direction: column; align-items: center; width: 200px; min-height: 260px; justify-content: flex-end; }
.bubble { position: relative; margin: 0 0 10px; padding: 12px 18px; border-radius: 18px; background: var(--card); border: 1.5px solid var(--line); font: 600 18px var(--font-title); animation: pop 0.4s ease-out; }
.bubble::after { content: ''; position: absolute; bottom: -8px; left: 50%; width: 14px; height: 14px; background: var(--card); border-right: 1.5px solid var(--line); border-bottom: 1.5px solid var(--line); rotate: 45deg; }
/* The animation has a pink ground of its own. */
img { width: 200px; border-radius: 50%; animation: pop 0.4s ease-out; }
/* On a phone he comes in at the right edge, over the bottom of the page. */
@media (max-width: 699px) {
  .row { flex-direction: column; gap: 8px; width: min(340px, 100%); }
  .hello { align-self: flex-end; width: 150px; min-height: 0; }
  .hello img { width: 110px; }
  .bubble { font-size: 15px; padding: 8px 12px; }
}
@keyframes pop { from { opacity: 0; translate: 16px 0; scale: 0.9; } }
</style>
