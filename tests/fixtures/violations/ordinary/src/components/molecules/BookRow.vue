<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { shelf } from '../../texts/shelf'
import AppButton from '../atoms/AppButton.vue'
import BookIcon from '../atoms/BookIcon.vue'

const props = defineProps<{ id: string; title: string; rating?: number; compact?: boolean }>()
defineSlots<{ add(): unknown; fade(scope: { item: string }): unknown }>()
const { id, ...shown } = props
</script>

<template>
  <article :id="id" lang="da" :style="{ opacity: compact ? '0.5' : '1', color: 'var(--ink)' }">
    <BookIcon color="red" size="24px" sort-key="finishedAt" class="icon Large" data-test="Book icon" />
    <RouterLink to="/book/12#add" aria-describedby="help Text" :title="shelf.pages(12)">{{ shown.title }}</RouterLink>
    <AppButton kind="quiet" :label="shelf.retry"><template #icon>+</template></AppButton>
    <span v-if="rating">{{ '★'.repeat(rating) }} {{ rating }}/5 · 100 %</span>
    <Teleport to="#add"><input type="file" accept="image/*" /></Teleport>
    <small>{{ rating ? `${rating}/5` : '–' }}</small>
    <input type="text" autocomplete="off" inputmode="numeric" pattern="[0-9]+" />
    <Transition name="fade"><slot name="add" /></Transition>
    <slot name="fade" :item="title" />
  </article>
</template>
