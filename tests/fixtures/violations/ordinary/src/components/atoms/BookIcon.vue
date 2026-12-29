<script setup lang="ts">
defineProps<{ color: 'red' | 'blue'; size?: string; sortKey?: string }>()
const emit = defineEmits<{ chosen: [] }>()

// Opens the place in the address, for example /book/12#add.
function showAdd() {
  document
    .querySelector<HTMLAnchorElement>('#add')
    ?.scrollIntoView({ behavior: 'smooth' })
  document.querySelectorAll('main #fade').forEach((place) => place.classList.remove('new')) // see #789
  emit('chosen')
}
</script>

<template>
  <svg viewBox="0 0 24 24" fill="currentColor" :class="['icon', color]" :style="{ width: size }" @click="showAdd">
    <path d="M4 6h16v2H4z" />
  </svg>
</template>

<style scoped>
/* Red and white books, see #123 and #456. */
.icon {
  --size: 24px;
  -webkit-mask: linear-gradient(black 80%, transparent);
  mask-image: linear-gradient(#000, transparent);
  white-space: nowrap;
  transition: color 200ms;
}

#fade {
  color: transparent;
}
</style>
