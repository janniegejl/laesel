<script setup lang="ts">
import { getFirestore } from 'firebase/firestore'

const books = getFirestore()
</script>

<template>
  <p>{{ books }}</p>
</template>
