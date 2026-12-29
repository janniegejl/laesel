<script setup lang="ts">
defineProps<{ note: string }>()
</script>

<template>
  <p v-bind="{ id: note }" />
</template>
