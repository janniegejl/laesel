<script setup lang="ts">
import { useToast } from '../../composables/useToast'

const message = useToast()
</script>

<template>
  <p>{{ message }}</p>
</template>
