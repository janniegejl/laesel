<script setup lang="ts">
import { common } from '../../texts/common'
</script>

<template>
  <main class="start-page">
    <h1>{{ common.appName }}</h1>
    <p>{{ common.startIntro }}</p>
  </main>
</template>

<style scoped>
.start-page {
  max-width: 1240px;
  margin-inline: auto;
  padding: var(--space-48) max(5vw, var(--space-16));
}

h1 {
  font: var(--text-app-title);
}

p {
  margin: var(--space-12) 0 0;
  color: var(--muted);
}
</style>
