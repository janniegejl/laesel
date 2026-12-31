<script setup lang="ts">
import { ref } from 'vue'
import WavingDonkey from '../../components/molecules/WavingDonkey.vue'

const said = ref('')
</script>

<template>
  <div class="page">
    <WavingDonkey />
    <h1>Læsel</h1>
    <p class="lead">Din læsedagbog. Alt, du har læst, samlet på én reol.</p>
    <ul>
      <li><strong>Reolen</strong> År for år.</li>
      <li><strong>Æselører</strong> Citater og noter, du vil huske.</li>
      <li><strong>Bogholderi</strong> Sider, lande og dit eget mål.</li>
    </ul>
    <button type="button" class="go" @click="said = 'Her opretter man sig.'">Lav din reol</button>
    <button type="button" class="quiet" @click="said = 'Her logger man ind.'">
      Jeg har allerede en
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
  padding: 40px 20px;
  text-align: center;
}

h1 {
  margin: 0;
  font-family: var(--font-title);
  font-size: 48px;
}

p {
  margin: 0;
  color: var(--muted);
}

ul {
  width: 100%;
  margin: 8px 0;
  padding: 0;
  list-style: none;
  text-align: left;
}

li {
  padding: 12px 0;
  border-top: 1px solid var(--line);
  color: var(--muted);
}

strong {
  display: inline-block;
  min-width: 110px;
  color: var(--ink);
  font-family: var(--font-title);
}

button {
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
