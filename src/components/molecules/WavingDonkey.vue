<script setup lang="ts">
// The donkey says hello over the sign-in form: only his upper half, as on a profile picture.
import { signIn as texts } from '../../texts/signIn'

// A constant: a fixed address in the template would have to exist when the app is built.
const DONKEY = '/aeslet-vinker.svg'
// A picture of its own: the site forbids a style inside an SVG, so he is moved from here.
const ARM = '/aeslet-vinker-arm.svg'
</script>

<template>
  <div class="waving-donkey">
    <p class="bubble">{{ texts.hello }}</p>
    <div class="portrait">
      <img :src="DONKEY" :alt="texts.donkey" />
      <img class="arm" :src="ARM" alt="" />
    </div>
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

.portrait {
  position: relative;
  width: 140px;
  height: 140px;
  overflow: hidden;
  border-radius: 50%;
  background: var(--portrait);
}

img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

/* Round his shoulder, which is (320, 490) in the drawing's viewBox "-10 14 532 532". */
.arm {
  transform-origin: 62% 89.5%;
  animation: wave 1.4s ease-in-out infinite;
}

@keyframes wave {
  50% {
    transform: rotate(-6deg);
  }
}
</style>
