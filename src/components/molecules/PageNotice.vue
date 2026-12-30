<script setup lang="ts">
defineProps<{
  /** What has happened, and what she can do about it. */
  message: string
  /** Something went as she wanted, so it does not look like a problem. */
  isGood?: boolean
}>()
</script>

<!-- Stays until it is no longer true, unlike AppToast. The element around it says how it is read aloud. -->
<template>
  <div class="page-notice" :class="{ good: isGood }">
    <p>{{ message }}</p>
    <!-- Usually one button. Two when only she can decide. -->
    <slot />
  </div>
</template>

<style scoped>
.page-notice {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-10) var(--space-16);
  padding: var(--space-14) var(--space-18);
  border: 1.5px solid var(--error);
  border-radius: var(--radius-card);
  background: var(--card);
}

.good {
  border-color: var(--line);
}

p {
  flex: 1 1 260px;
  margin: 0;
  overflow-wrap: anywhere;
}
</style>
