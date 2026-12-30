<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { shelf } from '../../texts/shelf'
import AppButton from '../atoms/AppButton.vue'
import BookIcon from '../atoms/BookIcon.vue'
import BookLink from '../atoms/BookLink.vue'

const props = defineProps<{ id: string; title: string; rating?: number; compact?: boolean }>()
defineSlots<{ add(): unknown; fade(scope: { item: string }): unknown }>()
const { id, ...shown } = props
const palette = { gold: 'var(--accent)' }
</script>

<template>
  <article :id="id" lang="da" :style="{ opacity: compact ? '0.5' : '1', color: 'var(--ink)' }">
    <BookIcon color="red" size="24px" sort-key="finishedAt" class="icon Large" data-test="Book icon" />
    <RouterLink to="/book/12#add" aria-describedby="help Text" :title="shelf.pages(12)">{{ shown.title }}</RouterLink>
    <AppButton kind="quiet" :label="shelf.retry"><template #icon>+</template></AppButton>
    <span v-if="rating">{{ '★'.repeat(rating) }} {{ rating }}/5 · 100 %</span>
    <RouterLink v-if="id > ''" class="add" to="#add">{{ shelf.heading }}</RouterLink>
    <component :is="id ? RouterLink : 'span'" to="#add">{{ shelf.heading }}</component>
    <BookLink id="shelf" to="#add">{{ shelf.heading }}</BookLink>
    <Teleport to="#add"><input type="file" accept="image/*" /></Teleport>
    <small>{{ rating ? `${rating}/5` : '–' }}</small>
    <input type="text" autocomplete="off" inputmode="numeric" pattern="[0-9]+" />
    <Transition name="fade" enter-active-class="fade active"><slot name="add" /></Transition>
    <KeepAlive include="StartPage"><i :style="{ width: '1px', color: palette.gold, height: '2px' }" /></KeepAlive>
    <svg><filter id="soft"><feGaussianBlur in="SourceAlpha" stdDeviation="2" /></filter></svg>
    <slot name="fade" :item="title" />
  </article>
</template>
