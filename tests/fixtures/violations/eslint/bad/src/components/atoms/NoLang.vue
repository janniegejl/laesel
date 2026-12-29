<script setup>
const props = defineProps({ book: { type: Object, required: true } })
const total = props.book.pagess.count.toFixd(2)
</script>

<template>
  <p>{{ total }}</p>
</template>
