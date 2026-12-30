<script setup lang="ts">
import { motifParts, type MotifName } from '../../design/motifs'

defineProps<{
  name: MotifName
  color: string
}>()
</script>

<!-- Fills the element around it, and stands on the bottom of it. Hidden from screen readers: it says nothing about the book. -->
<template>
  <svg viewBox="0 0 100 150" preserveAspectRatio="xMidYMax slice" aria-hidden="true" class="motif" :style="{ color }">
    <path
      v-for="part in motifParts(name)"
      :key="part.d"
      :d="part.d"
      :class="{ open: part.open, light: part.light }"
      :stroke-width="part.line ?? 0"
      :opacity="part.light"
    />
  </svg>
</template>

<style scoped>
.motif {
  display: block;
  width: 100%;
  height: 100%;
}

path {
  fill: currentColor;
  stroke: currentColor;
  stroke-linejoin: round;
}

.light {
  color: var(--book-highlight);
}

.open {
  fill: none;
}
</style>
