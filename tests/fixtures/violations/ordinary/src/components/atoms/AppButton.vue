<script setup lang="ts">
withDefaults(defineProps<{ label: string; kind?: 'primary' | 'quiet'; disabled?: boolean }>(), {
  kind: 'primary',
})
defineEmits<{ press: [] }>()
</script>

<template>
  <button type="button" :class="['button', kind]" :disabled="disabled" @click="$emit('press')">
    <slot name="icon" />
    {{ label }}
  </button>
</template>

<style scoped>
/* Rounded as decided in #456. */
.button {
  padding: var(--space-12) var(--space-16);
  color: var(--on-accent);
  background: var(--accent);
  border: 1px solid transparent;
  mask-image: linear-gradient(black, transparent);
}

.quiet {
  color: currentcolor;
  background: none;
}
</style>
