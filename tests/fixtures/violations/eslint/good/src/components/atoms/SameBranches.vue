<script setup lang="ts">
function label(count: number) {
  return count > 1 ? 'many' : 'one'
}
</script>

<template>
  <p>{{ label(2) }}</p>
</template>
