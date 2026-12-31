<script setup lang="ts">
import a from './arm-a.svg'
import b from './arm-b.svg'
import c from './arm-c.svg'

const ARMS = [
  { name: 'A: kun hoven vinker', picture: a },
  { name: 'B: ingen arm', picture: b },
  { name: 'C: armen bag kroppen', picture: c },
]
</script>

<template>
  <div class="page">
    <figure v-for="arm in ARMS" :key="arm.name">
      <img :src="arm.picture" :alt="arm.name" />
      <figcaption>{{ arm.name }}</figcaption>
    </figure>
  </div>
</template>

<style scoped>
.page { display: flex; flex-direction: column; align-items: center; gap: 20px; padding: 24px; }
figure { margin: 0; text-align: center; }
img { width: 150px; height: 150px; border-radius: 50%; background: #f4dfe6; }
figcaption { margin-top: 8px; font: 500 15px var(--font-text); color: var(--ink); }
</style>
