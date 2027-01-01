<script setup lang="ts">
import { ref } from 'vue'

// Only for show: the picture stays in the page.
const picture = ref('')
const colour = ref('#2f5d57')
const title = ref('')
const author = ref('')

function example() {
  colour.value = '#a8452f'
  picture.value =
    'data:image/svg+xml,' +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="300"><rect width="200" height="300" fill="#a8452f"/><circle cx="100" cy="190" r="55" fill="#f2c9a0"/><text x="100" y="60" fill="#fdf3e4" font-size="26" font-family="serif" text-anchor="middle">Lyset i maj</text><text x="100" y="92" fill="#fdf3e4" font-size="15" text-anchor="middle">Ida Lund</text></svg>',
    )
}

/** The colour of the spine is the average of the picture. */
function choose(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file) return
  const image = new Image()
  image.onload = () => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 1
    const paint = canvas.getContext('2d')
    paint?.drawImage(image, 0, 0, 1, 1)
    const [red = 0, green = 0, blue = 0] = paint?.getImageData(0, 0, 1, 1).data ?? []
    colour.value = `rgb(${red} ${green} ${blue})`
    picture.value = image.src
  }
  image.src = URL.createObjectURL(file)
}
</script>

<template>
  <div class="page">
    <h1>Tilføj bog</h1>
    <label class="pick">
      <input type="file" accept="image/*" @change="choose" />
      {{ picture ? 'Vælg et andet billede' : 'Tag et billede af forsiden' }}
    </label>
    <button v-if="!picture" type="button" class="quiet" @click="example">Vis et eksempel</button>
    <div v-if="picture" class="result">
      <img :src="picture" alt="Forsiden" />
      <div class="spine" :style="{ background: colour }">
        <span>{{ title || 'Titel' }}</span>
      </div>
      <div class="back" :style="{ background: colour }">
        <p>Bagsiden</p>
      </div>
    </div>
    <label>Titel<input v-model="title" type="text" /></label>
    <label>Forfatter<input v-model="author" type="text" /></label>
    <button type="button" class="go">Gem bogen</button>
  </div>
</template>

<style scoped>
.page {
  display: grid;
  gap: 14px;
  padding: 24px 16px;
}

h1 {
  margin: 0;
  font-family: var(--font-title);
}

label {
  display: grid;
  gap: 4px;
}

input[type='text'] {
  min-height: 44px;
  padding: 0 12px;
  border: 1.5px solid var(--line);
  border-radius: 10px;
  background: var(--card);
  color: var(--ink);
  font: 16px var(--font-text);
}

.pick {
  position: relative;
  justify-items: center;
  padding: 16px;
  border: 2px dashed var(--line);
  border-radius: var(--radius-card);
  cursor: pointer;
}

.pick input {
  position: absolute;
  inset: 0;
  opacity: 0;
}

.result {
  display: flex;
  justify-content: center;
  align-items: flex-end;
  gap: 12px;
}

img,
.back {
  width: 110px;
  height: 165px;
  object-fit: cover;
  border-radius: 3px 7px 7px 3px;
}

.spine {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 165px;
  border-radius: 4px 4px 0 0;
  color: #fdf3e4;
  font: 600 14px var(--font-title);
  writing-mode: vertical-rl;
  rotate: 180deg;
  overflow: hidden;
}

.back {
  display: grid;
  place-items: center;
  color: #fdf3e4;
}

button {
  min-height: 44px;
  border: 0;
  border-radius: 999px;
  font: 600 16px var(--font-text);
}

.go {
  background: var(--accent);
  color: #1d1520;
}

.quiet {
  background: none;
  color: var(--ink);
  text-decoration: underline;
}
</style>
