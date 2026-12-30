<script setup lang="ts">
import { iconParts, type IconName } from '../../design/icons'

withDefaults(
  defineProps<{
    name: IconName
    /** For the heart of a favourite: filled with the colour for something chosen. */
    filled?: boolean
    /** In pixels. Without it, the button or option around the icon decides. */
    size?: number
  }>(),
  { filled: false, size: undefined },
)
</script>

<!-- Hidden from screen readers: the text or button around the icon says what it means. -->
<template>
  <svg viewBox="0 0 24 24" aria-hidden="true" class="icon" :class="{ filled }" :width="size" :height="size">
    <path
      v-for="part in iconParts(name)"
      :key="part.d"
      :d="part.d"
      :fill="part.filled && 'currentColor'"
      :stroke-width="part.strokeWidth"
    />
  </svg>
</template>

<style scoped>
.icon {
  flex: none;
  fill: none;
  stroke: currentColor;
  stroke-width: var(--icon-stroke, 1.8);
  stroke-linecap: round;
  stroke-linejoin: round;
}

.icon:not([width]) {
  width: var(--icon-size, 22px);
  height: var(--icon-size, 22px);
}

.filled {
  fill: currentColor;
  color: var(--selected);
}
</style>
