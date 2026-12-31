<script setup lang="ts">
defineProps<{
  /** Leave it out when one line is enough, as when a search finds nothing. */
  title?: string
  message: string
  /** One more line, for the few it helps. */
  hint?: string
}>()
</script>

<template>
  <div class="empty-state">
    <!-- A drawing over the words. -->
    <slot name="art" />
    <h2 v-if="title">{{ title }}</h2>
    <p>{{ message }}</p>
    <p v-if="hint">{{ hint }}</p>
    <!-- At most one button, which shows how to begin. -->
    <slot />
  </div>
</template>

<style scoped>
.empty-state {
  padding: var(--space-48) var(--space-16);
  border-radius: var(--radius-empty);
  background: var(--card);
  text-align: center;
  overflow-wrap: anywhere;
}

h2 {
  margin-bottom: var(--space-8);
  font-size: 30px;
}

p {
  max-width: 46ch;
  margin: 0 auto;
  color: var(--muted);
}

p:not(:last-child) {
  margin-bottom: var(--space-20);
}
</style>
