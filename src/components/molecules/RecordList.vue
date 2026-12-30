<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import { account as texts } from '../../texts/account'
import AppButton from '../atoms/AppButton.vue'

const props = defineProps<{
  title: string
  /** What it means for her. */
  help: string
  rows: readonly string[]
  /** How many there are. A row can stand for more than one. */
  total: number
}>()

/** Enough to see what it is about. There can be hundreds. */
const FIRST = 8
const isWhole = ref(false)
const shown = computed(() => (isWhole.value ? props.rows : props.rows.slice(0, FIRST)))

const list = useTemplateRef('list')
async function showAll() {
  isWhole.value = true
  await nextTick()
  // The button is gone, so the keyboard goes on from the list.
  list.value?.focus()
}
</script>

<template>
  <section class="record-list">
    <h4>{{ title }}</h4>
    <p>{{ help }}</p>
    <ul ref="list" tabindex="-1">
      <!-- By number, as two rows can be the same. -->
      <li v-for="(row, index) in shown" :key="index">{{ row }}</li>
    </ul>
    <AppButton v-if="rows.length > shown.length" variant="ghost" @click="showAll">
      {{ texts.showAll(total) }}
    </AppButton>
  </section>
</template>

<style scoped>
.record-list {
  overflow-wrap: anywhere;
}

h4 {
  margin: 0;
  font: var(--text-button-primary);
}

p {
  margin: var(--space-4) 0 var(--space-8);
  color: var(--muted);
}

ul {
  display: grid;
  gap: var(--space-4);
  margin: 0 0 var(--space-10);
  padding-left: var(--space-20);
}

ul:focus {
  outline: none;
}
</style>
