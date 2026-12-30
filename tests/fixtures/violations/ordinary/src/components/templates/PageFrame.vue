<script setup lang="ts">
import { useToast } from '../../composables/useToast'

const { message } = useToast()
</script>

<template>
  <main>
    <slot />
    <p role="status">{{ message }}</p>
  </main>
</template>
