<script setup lang="ts">
import { RouterLink } from 'vue-router'

defineProps<{ id: string; to: string }>()
</script>

<template>
  <RouterLink :id="id" :to="to"><slot /></RouterLink>
</template>
