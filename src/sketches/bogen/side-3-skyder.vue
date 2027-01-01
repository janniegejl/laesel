<script setup lang="ts">
import { computed, ref } from 'vue'

const page = ref(112)
const pages = 285
const percent = computed(() => Math.round((page.value / pages) * 100))
</script>

<template>
  <div class="row">
    <p><strong>Side {{ page }}</strong> af {{ pages }}</p>
    <p class="quiet">{{ percent }} %</p>
    <input v-model.number="page" type="range" min="0" :max="pages" aria-label="Jeg er på side" />
  </div>
</template>

<style scoped>
.row {
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: baseline;
  gap: 6px 12px;
  max-width: 360px;
  margin: 0 auto;
  padding: 14px 0;
  border-block: 1px solid var(--line);
  color: var(--ink);
  font-family: var(--font-text);
}

p {
  margin: 0;
  font-size: 18px;
}

.quiet {
  color: var(--muted);
}

input {
  grid-column: 1 / -1;
  width: 100%;
  height: 44px;
  accent-color: var(--accent);
}
</style>
