<script setup lang="ts">
// A part of a form with its name over it. Folded, it waits for her to open it.
defineProps<{
  title: string
  folded?: boolean
  /** A folded part as a card of its own. */
  card?: boolean
  /** What is in it, so she can see that without opening it. */
  says?: string
  /** Parts with the same group: one is open at a time. */
  group?: string
}>()
</script>

<template>
  <!-- What is in a folded part is on the page all along, so nothing she wrote is lost by folding it. -->
  <component :is="folded ? 'details' : 'section'" class="form-section" :class="{ card }" :name="group">
    <component :is="folded ? 'summary' : 'h3'" class="name">
      <span class="head">
        <span>{{ title }}</span>
        <span v-if="says" class="says">{{ says }}</span>
      </span>
    </component>
    <div class="parts"><slot /></div>
  </component>
</template>

<style scoped>
.form-section {
  padding-top: var(--space-12);
  border-top: 1.5px solid var(--line);
}

.card {
  padding: var(--space-8) var(--space-12);
  border-top: 0;
  border-radius: var(--radius-card);
  background: var(--card-raised);
}

.card[open] {
  padding-bottom: var(--space-16);
}

.name {
  margin: 0;
  font: 600 18px var(--font-title);
}

.head {
  display: grid;
  min-width: 0;
}

.says {
  overflow: hidden;
  color: var(--muted);
  font: var(--text-small);
  text-overflow: ellipsis;
  white-space: nowrap;
}

summary {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--space-12);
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
