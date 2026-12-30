<script setup lang="ts">
import { dogEars as texts } from '../../texts/dogEars'
import { LOGO } from '../../design/logo'

const emit = defineEmits<{ click: [] }>()

/** The ears of the logo, taken as they are drawn there. */
const EARS = LOGO.filter(({ part, d }) => part !== 'letter' || d.startsWith('M796.3') || d.startsWith('M1135.5'))
</script>

<!-- Floats in the corner when the button at the top cannot be seen. A round plus on a phone. -->
<template>
  <div class="floating-fold">
    <svg class="ears" viewBox="560 -850 760 420" aria-hidden="true">
      <path v-for="{ d, part } in EARS" :key="d" :d="d" :class="part" />
    </svg>
    <button type="button" :aria-label="texts.form.add" @click="emit('click')">
      <span class="long">{{ texts.fold }}</span>
      <span class="short" aria-hidden="true">+</span>
    </button>
  </div>
</template>

<style scoped>
.floating-fold {
  position: fixed;
  right: var(--space-24);
  bottom: calc(var(--space-24) + env(safe-area-inset-bottom));
  z-index: 5;
}

.ears {
  position: absolute;
  bottom: calc(100% - 8px);
  left: 50%;
  width: 92px;
  filter: drop-shadow(var(--shadow-badge));
  transform: translateX(-50%);
  pointer-events: none;
}

.letter {
  fill: var(--plum-fixed);
}

.innerEar {
  fill: var(--book-rose);
}

.fold {
  fill: var(--accent);
}

button {
  position: relative;
  min-width: 56px;
  min-height: 56px;
  padding: 0 var(--space-24);
  border: 0;
  border-radius: var(--radius-pill);
  background: var(--accent);
  color: var(--on-accent);
  box-shadow: var(--shadow-toast);
  font: var(--text-button-primary);
  cursor: pointer;
}

.short {
  display: none;
  font-size: 30px;
  line-height: 1;
}

@media (max-width: 640px) {
  button {
    padding: 0;
  }

  .long {
    display: none;
  }

  .short {
    display: inline;
  }

  .ears {
    width: 70px;
  }
}
</style>
