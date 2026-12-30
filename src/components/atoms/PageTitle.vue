<script setup lang="ts">
withDefaults(
  defineProps<{
    title: string
    /** 1 for the title of the page itself, 2 for a part of a page. They look the same. */
    level?: 1 | 2
  }>(),
  { level: 1 },
)
</script>

<template>
  <div class="page-title">
    <div class="start">
      <slot name="back" />
      <component :is="level === 1 ? 'h1' : 'h2'" class="heading">{{ title }}</component>
    </div>
    <div v-if="$slots.actions" class="actions"><slot name="actions" /></div>
  </div>
</template>

<style scoped>
.page-title {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-10) var(--space-14);
  margin-bottom: var(--space-18);
}

/* As wide as the title, so the actions move below when there is no room for both. */
.start {
  display: flex;
  flex: 1 1 auto;
  align-items: center;
  gap: var(--space-14);
  max-width: 100%;
}

.heading {
  font: var(--text-page-title);
  overflow-wrap: anywhere;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-10);
  margin-left: auto;
}
</style>
