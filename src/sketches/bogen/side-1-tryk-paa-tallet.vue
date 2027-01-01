<script setup lang="ts">
import { computed, ref } from 'vue'

const page = ref(112)
const pages = 285
const percent = computed(() => Math.min(100, Math.round(((page.value || 0) / pages) * 100)))
</script>

<template>
  <div class="card">
    <p class="percent">{{ percent }} %</p>
    <div class="bar"><div :style="{ width: `${percent}%` }" /></div>
    <label>
      Side
      <input v-model.number="page" inputmode="numeric" aria-label="Jeg er på side" />
      af {{ pages }}
    </label>
    <p class="quiet">Tryk på tallet for at rette det</p>
  </div>
</template>

<style scoped>
.card {
  display: grid;
  gap: 12px;
  max-width: 360px;
  margin: 0 auto;
  padding: 20px;
  border-radius: var(--radius-card);
  background: var(--card);
  color: var(--ink);
  font-family: var(--font-text);
  text-align: center;
}

.percent {
  margin: 0;
  font: 600 40px var(--font-title);
}

.bar {
  height: 10px;
  overflow: hidden;
  border-radius: 999px;
  background: var(--line);
}

.bar div {
  height: 100%;
  background: var(--accent);
}

label {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 8px;
  font-size: 18px;
}

input {
  width: 4ch;
  min-height: 44px;
  border: 0;
  border-bottom: 2px dashed var(--accent);
  background: none;
  color: inherit;
  font: 600 26px var(--font-title);
  text-align: center;
}

.quiet {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
}
</style>
