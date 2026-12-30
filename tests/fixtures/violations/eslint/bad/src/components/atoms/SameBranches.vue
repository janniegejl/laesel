<script setup lang="ts">
function label(count: number) {
  return count > 1 ? 'many' : 'many'
}
</script>

<template>
  <p>{{ label(2) }}</p>
</template>
