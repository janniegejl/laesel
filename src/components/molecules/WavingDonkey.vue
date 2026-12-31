<script setup lang="ts">
// The donkey says hello over the sign-in form: only his upper half, as on a profile picture.
import { signIn as texts } from '../../texts/signIn'

// A constant: a fixed address in the template would have to exist when the app is built.
const DONKEY = '/aeslet-vinker.svg'
</script>

<template>
  <div class="waving-donkey">
    <p class="bubble">{{ texts.hello }}</p>
    <img :src="DONKEY" :alt="texts.donkey" />
  </div>
</template>

<style scoped>
.waving-donkey {
  display: grid;
  justify-items: center;
  gap: var(--space-14);
}

.bubble {
  position: relative;
  margin: 0;
  padding: var(--space-10) var(--space-18);
  border: 1.5px solid var(--line);
  border-radius: var(--radius-card);
  background: var(--card);
  font-family: var(--font-title);
  font-size: 18px;
}

.bubble::after {
  content: '';
  position: absolute;
  bottom: -8px;
  left: calc(50% - 7px);
  width: 14px;
  height: 14px;
  border-right: 1.5px solid var(--line);
  border-bottom: 1.5px solid var(--line);
  background: var(--card);
  rotate: 45deg;
}

img {
  width: 140px;
  height: 140px;
  border-radius: 50%;
  background: var(--portrait);
}
</style>
