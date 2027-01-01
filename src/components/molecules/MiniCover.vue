<script setup lang="ts">
import { computed } from 'vue'
import { coverLook } from '../../logic/covers'
import type { Book } from '../../logic/types'
import CoverMotif from '../atoms/CoverMotif.vue'

const props = defineProps<{ book: Book }>()
const look = computed(() => coverLook(props.book))
</script>

<!-- A small picture of a cover. What it stands on says which book it is, so it is hidden from screen readers. -->
<template>
  <span
    class="mini-cover"
    aria-hidden="true"
    :style="{ '--cover-background': look.background, '--cover-text': look.text }"
  >
    <!-- Her own picture has the title on it. -->
    <img v-if="book.coverPhoto" :src="book.coverPhoto" alt="" class="photo" />
    <template v-else>
      <CoverMotif class="motif" :name="look.motif" :color="look.motifColor" />
      <span class="title">{{ book.title }}</span>
    </template>
  </span>
</template>

<style scoped>
.mini-cover {
  position: relative;
  display: block;
  width: 76px;
  height: 114px;
  overflow: hidden;
  border-radius: 3px 7px 7px 3px;
  background: var(--cover-background);
  color: var(--cover-text);
}

.motif {
  position: absolute;
  inset: 0;
}

.photo {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.title {
  position: relative;
  display: -webkit-box;
  padding: var(--space-8) var(--space-8) 0;
  overflow: hidden;
  font: var(--text-spine);
  font-size: 12px;
  overflow-wrap: anywhere;
  text-align: left;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
}
</style>
