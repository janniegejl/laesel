<script setup lang="ts">
// A part of a form with its name over it. Folded, it waits for her to open it.
defineProps<{ title: string; folded?: boolean }>()
</script>

<template>
  <!-- What is in a folded part is on the page all along, so nothing she wrote is lost by folding it. -->
  <component :is="folded ? 'details' : 'section'" class="form-section">
    <component :is="folded ? 'summary' : 'h3'" class="name">{{ title }}</component>
    <div class="parts"><slot /></div>
  </component>
</template>

<style scoped>
.form-section {
  padding-top: var(--space-12);
  border-top: 1.5px solid var(--line);
}

.name {
  margin: 0;
  font: 600 18px var(--font-title);
}

summary {
  display: flex;
  justify-content: space-between;
  align-items: center;
  min-height: 44px;
  list-style: none;
  cursor: pointer;
}

summary::-webkit-details-marker {
  display: none;
}

summary::after {
  content: '+' / '';
}

[open] > summary::after {
  content: '–' / '';
}

summary:hover {
  color: var(--hover);
}

.parts {
  display: grid;
  gap: var(--space-14);
  margin-top: var(--space-12);
}
</style>
