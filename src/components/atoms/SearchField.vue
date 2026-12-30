<script setup lang="ts">
// The magnifying glass is put in by the one that uses it, as an atom holds no other component.
defineProps<{
  /** Read aloud, as the field has no label on the screen. */
  label: string
  placeholder: string
}>()
const query = defineModel<string>({ required: true })
</script>

<template>
  <div class="search-field">
    <span class="magnifier"><slot /></span>
    <input v-model="query" type="search" autocomplete="off" :aria-label="label" :placeholder="placeholder" />
  </div>
</template>

<style scoped>
.search-field {
  position: relative;
}

input {
  width: 100%;
  min-height: 44px;
  padding: var(--space-8) var(--space-16) var(--space-8) var(--space-44);
  border: 1.5px solid var(--line);
  border-radius: var(--radius-pill);
  background: var(--card);
  text-overflow: ellipsis;
}

input::placeholder {
  color: var(--muted);
  opacity: 1;
}

.magnifier {
  --icon-stroke: 2;

  display: flex;
  position: absolute;
  top: 50%;
  left: var(--space-16);
  color: var(--search-icon);
  transform: translateY(-50%);
  pointer-events: none;
}
</style>
