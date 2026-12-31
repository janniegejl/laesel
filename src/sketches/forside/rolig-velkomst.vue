<script setup lang="ts">
import { ref } from 'vue'

const DONKEY = '/aeslet-boeger.svg'
const said = ref('')
</script>

<template>
  <div class="page">
    <h1>Læsel</h1>
    <img :src="DONKEY" alt="Æslet med en stak bøger" />
    <h2>Din læsedagbog. Æslet bærer bøgerne.</h2>
    <p>Sæt dine bøger på reolen, fold æselører ved de sætninger, du vil huske, og se, hvad du har læst.</p>
    <button type="button" class="go" @click="said = 'Her kommer man til login.'">Kom i gang</button>
    <button type="button" class="quiet" @click="said = 'Her kommer man til login.'">Jeg har allerede en reol</button>
    <p role="status">{{ said }}</p>
  </div>
</template>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  max-width: 460px;
  margin: 0 auto;
  padding: 48px 20px;
  text-align: center;
}

h1,
h2 {
  margin: 0;
  font-family: var(--font-title);
}

h1 {
  font-size: 48px;
}

img {
  width: 180px;
}

p {
  margin: 0;
  color: var(--muted);
}

button {
  min-height: 48px;
  border: 0;
  border-radius: 999px;
  font: 600 17px var(--font-text);
  cursor: pointer;
}

.go {
  padding: 0 32px;
  background: var(--accent);
  color: #1d1520;
}

.quiet {
  background: none;
  color: var(--ink);
  text-decoration: underline;
}
</style>
