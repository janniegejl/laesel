<script setup lang="ts">
defineProps<{ note: string }>()
</script>

<template>
  <p v-bind="{ innerHTML: note }" />
</template>
