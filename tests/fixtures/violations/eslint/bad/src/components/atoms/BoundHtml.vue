<script setup lang="ts">
defineProps<{ note: string }>()
</script>

<template>
  <p :innerHTML="note" />
</template>
