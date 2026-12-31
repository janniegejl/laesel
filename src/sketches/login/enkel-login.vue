<script setup lang="ts">
import { ref } from 'vue'
import donkey from './vinker.svg'

const email = ref('')
const password = ref('')
</script>

<template>
  <div class="page">
    <div class="row">
      <form class="card" @submit.prevent>
        <p class="bubble">Hej! Godt at se dig.</p>
        <div class="portrait"><img :src="donkey" alt="Æslet vinker" /></div>
        <h1>Læsel</h1>
        <label>E-mail<input v-model="email" type="email" /></label>
        <label>Adgangskode<input v-model="password" type="password" /></label>
        <button type="submit" class="go">Log ind</button>
        <button type="button" class="google">Fortsæt med Google</button>
        <button type="button" class="google">Fortsæt med Apple</button>
        <div class="links">
          <button type="button">Glemt adgangskode?</button>
          <button type="button">Opret bruger</button>
        </div>
      </form>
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
.bubble { position: relative; align-self: center; margin: 0; padding: 10px 18px; border-radius: 18px; background: var(--card); border: 1.5px solid var(--line); font: 600 18px var(--font-title); }
.bubble::after { content: ''; position: absolute; bottom: -8px; left: calc(50% - 7px); width: 14px; height: 14px; background: var(--card); border-right: 1.5px solid var(--line); border-bottom: 1.5px solid var(--line); rotate: 45deg; }
/* Only his upper half is seen, as on a profile picture. */
.portrait { position: relative; align-self: center; flex: none; width: 140px; height: 140px; overflow: hidden; border-radius: 50%; background: #f4dfe6; }
.portrait img { position: absolute; top: 0; left: 0; width: 140px; height: 140px; max-width: none; }
</style>
