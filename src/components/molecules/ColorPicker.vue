<script setup lang="ts">
import { computed } from 'vue'
import { BOOK_PALETTE, OWN_COLOR_START } from '../../design/bookColors'
import { bookForm as texts } from '../../texts/bookForm'

defineProps<{ label: string }>()
/** As #rrggbb in small letters. Empty when the book gets its colour by itself. */
const color = defineModel<string>({ required: true })

const isOwn = computed(() => color.value !== '' && !BOOK_PALETTE.some(({ background }) => background === color.value))
const chooseOwn = (event: Event) => {
  color.value = (event.target as HTMLInputElement).value.toLowerCase()
}
</script>

<template>
  <fieldset class="color-picker">
    <legend>{{ label }}</legend>
    <div class="choices">
      <button type="button" class="automatic" :aria-pressed="color === ''" @click="color = ''">
        {{ texts.automatic }}
      </button>
      <button
        v-for="{ name, background } in BOOK_PALETTE"
        :key="name"
        type="button"
        class="swatch"
        :style="{ background }"
        :aria-label="texts.colors[name]"
        :title="texts.colors[name]"
        :aria-pressed="color === background"
        @click="color = background"
      />
      <label class="own" :class="{ chosen: isOwn }" :title="texts.ownColor">
        <input type="color" :value="isOwn ? color : OWN_COLOR_START" :aria-label="texts.ownColor" @input="chooseOwn" />
        <span>{{ texts.chooseColor }}</span>
      </label>
    </div>
  </fieldset>
</template>

<style scoped>
.color-picker {
  margin: 0;
  padding: 0;
  border: 0;
}

legend {
  margin-bottom: var(--space-8);
  padding: 0;
  font: var(--text-label);
}

.choices {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-8);
}

.swatch,
.own input {
  flex: none;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 2px solid var(--bg);
  border-radius: 50%;
  box-shadow: 0 0 0 1.5px var(--line);
}

.automatic {
  min-height: 44px;
  padding: 0 var(--space-16);
  border: 2px solid var(--bg);
  border-radius: var(--radius-control);
  background: var(--card);
  box-shadow: 0 0 0 1.5px var(--line);
  color: var(--ink);
  font-size: 15px;
}

.own {
  display: flex;
  align-items: center;
  gap: var(--space-8);
  min-height: 44px;
  font-size: 15px;
  cursor: pointer;
}

.own input {
  background: none;
  cursor: pointer;
  overflow: hidden;
}

.own input::-webkit-color-swatch-wrapper {
  padding: 0;
}

.own input::-webkit-color-swatch {
  border: 0;
  border-radius: 50%;
}

.own input::-moz-color-swatch {
  border: 0;
  border-radius: 50%;
}

button[aria-pressed='true'],
.own.chosen input {
  box-shadow: 0 0 0 3px var(--ink);
}

/* Outside the ring of the chosen one, so both can be seen. */
button:focus-visible,
input:focus-visible {
  outline-offset: 4px;
}

@media (hover: hover) {
  .swatch:hover,
  .automatic:hover,
  .own input:hover {
    transform: translateY(-2px);
  }
}
</style>
