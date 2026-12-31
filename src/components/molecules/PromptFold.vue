<script setup lang="ts">
// The folded corner of the book, as on a dog-ear but without the tick. Only to be looked at.
import { useId } from 'vue'
import { FLAT, FOLD_SHADOW } from '../../design/fold'

const id = useId()
</script>

<template>
  <svg class="prompt-fold" viewBox="0 0 116 116" aria-hidden="true">
    <linearGradient :id="id" gradientUnits="userSpaceOnUse" x1="20" y1="96" x2="66" y2="50">
      <stop v-for="[offset, color] in FLAT" :key="offset" :offset="offset" :stop-color="color" />
    </linearGradient>
    <path class="under" d="M0 0H116V116z" />
    <path class="lines" d="M46 24H100M62 48H100M82 72H100" />
    <path
      :fill="`url(#${id})`"
      :style="{ color: FOLD_SHADOW }"
      d="M0 0C8 34 6 72 14 98Q18 106 30 104C60 100 90 106 116 116z"
    />
  </svg>
</template>

<style scoped>
.prompt-fold {
  overflow: visible;
  pointer-events: none;
  filter: drop-shadow(var(--shadow-badge));
}

.under {
  fill: var(--paper-under);
}

.lines {
  fill: none;
  stroke: var(--paper-line);
  stroke-width: 2.5;
}
</style>
