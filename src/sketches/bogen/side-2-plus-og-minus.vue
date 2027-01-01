<script setup lang="ts">
import { computed, ref } from 'vue'

const page = ref(112)
const pages = 285
const percent = computed(() => Math.round((page.value / pages) * 100))
const add = (step: number) => (page.value = Math.max(0, Math.min(pages, page.value + step)))
</script>

<template>
  <div class="card">
    <p class="head">Jeg er på side</p>
    <div class="step">
      <button type="button" aria-label="En side tilbage" @click="add(-1)">−</button>
      <p class="number">{{ page }}</p>
      <button type="button" aria-label="En side frem" @click="add(1)">+</button>
    </div>
    <div class="quick">
      <button type="button" @click="add(10)">+10</button>
      <button type="button" @click="add(25)">+25</button>
    </div>
    <div class="bar"><div :style="{ width: `${percent}%` }" /></div>
    <p class="quiet">{{ percent }} % af {{ pages }} sider</p>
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

p {
  margin: 0;
}

.head {
  font-weight: 600;
}

.step {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.number {
  font: 600 48px var(--font-title);
}

button {
  min-width: 56px;
  min-height: 56px;
  border: 1.5px solid var(--line);
  border-radius: 999px;
  background: var(--bg);
  color: inherit;
  font: 600 24px var(--font-text);
  cursor: pointer;
}

.quick {
  display: flex;
  justify-content: center;
  gap: 10px;
}

.quick button {
  min-height: 44px;
  font-size: 15px;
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

.quiet {
  color: var(--muted);
  font-size: 13px;
}
</style>
