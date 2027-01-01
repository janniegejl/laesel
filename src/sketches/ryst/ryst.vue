<script setup lang="ts">
import { ref } from 'vue'

const open = ref(true)
const title = ref('Havet i maj')
const shaking = ref(false)
const told = ref(false)

/** Beside the window: with something written it shakes and stays, and empty it closes. */
function beside() {
  if (title.value === '') return (open.value = false)
  told.value = true
  shaking.value = false
  requestAnimationFrame(() => requestAnimationFrame(() => (shaking.value = true)))
}
</script>

<template>
  <div class="stage">
    <p class="how">Tryk på det mørke omkring vinduet. Slet titlen, og prøv igen.</p>
    <div class="dim" @click.self="beside">
      <div v-if="open" class="window" :class="{ shaking }">
        <div class="top">
          <button type="button" class="round" aria-label="Tilbage" @click="open = false">←</button>
          <h2>Tilføj bog</h2>
          <button type="button" class="save" @click="open = false">Gem</button>
        </div>
        <label>Titel<input v-model="title" @input="shaking = told = false" /></label>
        <label>Forfatter<input /></label>
        <!-- The line has its place all along, so nothing above it moves when the words come. -->
        <p class="note" role="status">{{ told ? 'Du har noget, der ikke er gemt.' : '' }}</p>
      </div>
      <button v-else type="button" class="save" @click="open = true">Åbn igen</button>
    </div>
  </div>
</template>

<style scoped>
.stage {
  max-width: 375px;
  margin: 0 auto;
  color: var(--ink);
  font-family: var(--font-text);
}

.how {
  color: var(--muted);
  font-size: 14px;
}

.dim {
  display: grid;
  align-content: center;
  justify-items: center;
  min-height: 560px;
  padding: 28px;
  border-radius: var(--radius-card);
  background: #0009;
}

.window {
  display: grid;
  justify-self: stretch;
  gap: 14px;
  padding: 18px;
  border: 2px solid transparent;
  border-radius: var(--radius-dialog);
  background: var(--bg);
}

.top {
  display: flex;
  align-items: center;
  gap: 12px;
}

h2 {
  flex: 1;
  margin: 0;
  font: 600 22px var(--font-title);
}

button {
  min-width: 44px;
  min-height: 44px;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.round {
  border: 1.5px solid var(--line);
  border-radius: 50%;
}

.save {
  padding: 0 20px;
  border-radius: 999px;
  background: var(--accent);
  color: var(--on-accent);
  font-weight: 700;
}

label {
  display: grid;
  gap: 5px;
  font-size: 14px;
  font-weight: 600;
}

input {
  height: 48px;
  padding: 0 12px;
  border: 1.5px solid var(--line);
  border-radius: var(--radius-field);
  background: var(--card);
  color: inherit;
  font: 16px var(--font-text);
}

.note {
  min-height: 20px;
  margin: 0;
  line-height: 20px;
  text-align: center;
  font-size: 14px;
}

.shaking {
  border-color: var(--accent);
}

@media (prefers-reduced-motion: no-preference) {
  .shaking {
    animation: shake 0.4s ease-in-out;
    /* Drawn as one picture while it moves, so the letters do not dance. */
    will-change: transform;
  }
}

@keyframes shake {
  20% {
    transform: translate3d(-7px, 0, 0);
  }

  40% {
    transform: translate3d(6px, 0, 0);
  }

  60% {
    transform: translate3d(-4px, 0, 0);
  }

  80% {
    transform: translate3d(2px, 0, 0);
  }
}
</style>
