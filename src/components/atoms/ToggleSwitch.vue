<script setup lang="ts">
// A line with something that is on or off.
defineProps<{ label: string }>()
const on = defineModel<boolean>({ required: true })
</script>

<template>
  <label class="switch-line">
    <slot name="icon" />
    <span>{{ label }}</span>
    <input v-model="on" type="checkbox" role="switch" />
  </label>
</template>

<style scoped>
.switch-line {
  display: flex;
  align-items: center;
  gap: var(--space-12);
  min-height: 52px;
  border-top: 1.5px solid var(--line);
  font-size: 12px;
  cursor: pointer;
}

span {
  flex: 1;
  overflow-wrap: anywhere;
}

input {
  position: relative;
  flex: none;
  width: 44px;
  height: 26px;
  margin: 0;
  appearance: none;
  /* As a field to write in, until it is on. */
  border: 1.5px solid var(--line);
  border-radius: var(--radius-pill);
  background: var(--card);
  cursor: pointer;
}

input::after {
  content: '';
  position: absolute;
  top: 1.5px;
  left: 1.5px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: var(--muted);
}

input:checked {
  border-color: var(--accent);
  background: var(--accent);
}

input:checked::after {
  left: 19.5px;
  background: var(--on-accent);
}

input:focus-visible {
  outline: 3px solid var(--hover);
  outline-offset: 2px;
}

@media (prefers-reduced-motion: no-preference) {
  input::after {
    transition: left 0.15s;
  }
}
</style>
