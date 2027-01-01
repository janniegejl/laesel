<script setup lang="ts">
// The empty shelf: the donkey sleeps on it beside the place for the first book.
import { bookshelf as texts } from '../../texts/bookshelf'

// A constant: a fixed address in the template would have to exist when the app is built.
const DONKEY = '/aeslet-sover.svg'
</script>

<!-- Only to be looked at: the words under it say the same. -->
<template>
  <div class="sleeping-donkey" aria-hidden="true">
    <img :src="DONKEY" alt="" />
    <span class="place">{{ texts.spines.first }}</span>
  </div>
</template>

<style scoped>
.sleeping-donkey {
  display: flex;
  align-items: flex-end;
  justify-content: center;
  gap: var(--space-16);
  margin-bottom: var(--space-24);
  border-bottom: 14px solid var(--plank);
}

img {
  width: min(280px, 62%);
  /* The drawing ends where he lies. A margin in percent would follow the width of the page, not his. */
  transform-origin: 50% 100%;
  animation: breathe 3.5s ease-in-out infinite;
}

.place {
  display: grid;
  place-items: center;
  width: 80px;
  height: 130px;
  border: 2px dashed var(--muted);
  border-radius: var(--radius-book);
  color: var(--muted);
  font: var(--text-small);
}

@keyframes breathe {
  50% {
    transform: scale(1.015, 1.03);
  }
}
</style>
