<script setup lang="ts">
// How far she is: a large number with a step each way. The number can also be written.
import { bookForm } from '../../texts/bookForm'
import { bookshelf } from '../../texts/bookshelf'
import RoundButton from '../atoms/RoundButton.vue'
import TextField from '../atoms/TextField.vue'

const props = defineProps<{
  /** The number of pages of the book, when it is known. */
  pages?: number
  /** From 0 to 100, or null when it cannot be told. */
  percent: number | null
  error?: string
}>()
/** As written, so a wrong number stays in sight. */
const page = defineModel<string>({ required: true })
const emit = defineEmits<{ change: [] }>()

function step(by: number) {
  const next = Math.max(0, (Number(page.value) || 0) + by)
  page.value = String(props.pages ? Math.min(props.pages, next) : next)
  emit('change')
}
</script>

<template>
  <div class="page-stepper">
    <div class="step">
      <RoundButton :label="bookForm.pageBack" @click="step(-1)"><span aria-hidden="true">−</span></RoundButton>
      <TextField
        v-model="page"
        class="number"
        :label="bookForm.currentPage"
        :error="error"
        inputmode="numeric"
        autocomplete="off"
        @change="emit('change')"
      />
      <RoundButton :label="bookForm.pageForward" @click="step(1)"><span aria-hidden="true">+</span></RoundButton>
    </div>
    <template v-if="percent !== null">
      <div
        class="progress"
        role="progressbar"
        :aria-valuenow="percent"
        aria-valuemin="0"
        aria-valuemax="100"
        :aria-label="bookshelf.book.progress(percent)"
      >
        <div class="done" :style="{ width: `${percent}%` }" />
      </div>
      <p class="share">{{ bookshelf.book.share(percent, pages ?? 0) }}</p>
    </template>
  </div>
</template>

<style scoped>
.page-stepper {
  display: grid;
  gap: var(--space-12);
  width: 100%;
  padding: var(--space-18);
  border-radius: var(--radius-card);
  background: var(--card);
  text-align: center;
}

.step {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: var(--space-12);
}

.step span[aria-hidden] {
  font-size: 28px;
  line-height: 1;
}

.number :deep(input) {
  width: 100%;
  border-color: transparent;
  background: transparent;
  font: 600 40px var(--font-title);
  text-align: center;
}

.progress {
  height: 8px;
  overflow: hidden;
  border-radius: var(--radius-pill);
  background: var(--line);
}

.done {
  height: 100%;
  background: var(--accent);
}

.share {
  margin: 0;
  color: var(--muted);
  font: var(--text-small);
}
</style>
