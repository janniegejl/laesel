<script setup lang="ts">
import { ref } from 'vue'

const places = [
  { id: 'top', name: '1. Øverst ved blyant og skraldespand' },
  { id: 'corner', name: '2. Rundt mærke på selve forsiden' },
  { id: 'below', name: '3. Et stille link lige under bogen' },
]
const stars = ref(4)
const heart = ref(true)
const turned = ref<Record<string, boolean>>({})
const turn = (id: string) => (turned.value[id] = !turned.value[id])
</script>

<template>
  <div class="all">
    <section v-for="place in places" :key="place.id">
      <h2>{{ place.name }}</h2>
      <div class="screen">
        <div class="top">
          <button type="button" aria-label="Tilbage">←</button>
          <span class="space" />
          <button v-if="place.id === 'top'" type="button" aria-label="Vend om" @click="turn(place.id)">⟳</button>
          <button type="button" aria-label="Redigér">✎</button>
          <button type="button" aria-label="Slet">🗑︎</button>
        </div>

        <div class="cover" :class="{ turned: turned[place.id] }" @click="turn(place.id)">
          <strong>{{ turned[place.id] ? 'Bagsiden' : 'Havet i maj' }}</strong>
          <button v-if="place.id === 'corner'" type="button" class="badge" aria-label="Vend om">⟳</button>
        </div>
        <button v-if="place.id === 'below'" type="button" class="link" @click="turn(place.id)">⟳ Vend om</button>

        <div class="rate">
          <button v-for="n in 5" :key="n" type="button" :aria-label="`${n} stjerner`" @click="stars = n">
            {{ n <= stars ? '★' : '☆' }}
          </button>
          <button type="button" class="heart" aria-label="Hjerte" @click="heart = !heart">
            {{ heart ? '♥︎' : '♡' }}
          </button>
        </div>

        <h3>Havet i maj</h3>
        <p>Lea Skov · Startet 1. jan 2027</p>
      </div>
    </section>
  </div>
</template>

<style scoped>
.all {
  display: grid;
  gap: 28px;
  max-width: 375px;
  margin: 0 auto;
  color: var(--ink);
  font-family: var(--font-text);
}

h2 {
  font: 600 18px var(--font-title);
}

.screen {
  display: grid;
  justify-items: center;
  gap: 10px;
  padding: 16px;
  border: 1.5px solid var(--line);
  border-radius: var(--radius-card);
  background: var(--bg);
}

.top {
  display: flex;
  justify-self: stretch;
  gap: 6px;
}

.space {
  flex: 1;
}

button {
  min-width: 44px;
  min-height: 44px;
  border: 0;
  background: none;
  color: inherit;
  font: 20px var(--font-text);
  cursor: pointer;
}

.cover {
  position: relative;
  display: grid;
  justify-items: center;
  width: 200px;
  height: 290px;
  padding-top: 24px;
  box-sizing: border-box;
  border-radius: 3px 7px 7px 3px;
  background: var(--book-red);
  color: var(--book-red-text);
  font: 600 24px var(--font-title);
  cursor: pointer;
}

.turned {
  background: var(--card);
  color: var(--ink);
}

.badge {
  position: absolute;
  right: 10px;
  bottom: 10px;
  border-radius: 50%;
  background: var(--card);
  color: var(--ink);
}

.link {
  color: var(--muted);
  font-size: 15px;
}

.rate button {
  min-width: 38px;
  color: var(--muted);
  font-size: 30px;
}

.rate .heart {
  margin-left: 18px;
  color: var(--selected);
}

h3 {
  margin: 0;
  font: 600 26px var(--font-title);
}

p {
  margin: 0;
  color: var(--muted);
}
</style>
