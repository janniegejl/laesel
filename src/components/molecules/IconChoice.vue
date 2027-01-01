<script setup lang="ts">
// One of a few, each with its picture over the word. Pressing the chosen one again takes the choice back.
import { useId } from 'vue'
import type { IconName } from '../../design/icons'
import AppIcon from '../atoms/AppIcon.vue'

defineProps<{
  label: string
  options: readonly { value: string; label: string; icon: IconName }[]
}>()
/** Empty when nothing is chosen. */
const chosen = defineModel<string>({ required: true })

const name = useId()
const takeBack = (value: string) => {
  if (chosen.value === value) chosen.value = ''
}
</script>

<template>
  <fieldset>
    <legend>{{ label }}</legend>
    <div class="choices">
      <label v-for="one in options" :key="one.value" :class="{ chosen: chosen === one.value }">
        <input
          type="radio"
          :name="name"
          :value="one.value"
          :checked="chosen === one.value"
          @click="takeBack(one.value)"
          @change="chosen = one.value"
        />
        <AppIcon :name="one.icon" :size="22" />
        <span>{{ one.label }}</span>
      </label>
    </div>
  </fieldset>
</template>

<style scoped>
fieldset {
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
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--space-8);
}

label {
  position: relative;
  display: grid;
  justify-items: center;
  align-content: center;
  gap: var(--space-4);
  min-height: 60px;
  border: 1.5px solid var(--line);
  border-radius: var(--radius-field);
  background: var(--card);
  font-size: 12px;
  cursor: pointer;
}

.chosen {
  border-color: light-dark(var(--selected), var(--hover));
  background: var(--selected-surface);
}

label:hover {
  border-color: var(--hover);
}

label:has(:focus-visible) {
  outline: 3px solid var(--hover);
  outline-offset: 2px;
}

/* The real button lies invisibly on top. */
input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  opacity: 0;
  cursor: inherit;
}
</style>
