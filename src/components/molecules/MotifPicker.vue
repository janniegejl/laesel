<script setup lang="ts">
import { computed } from 'vue'
import type { MotifName } from '../../design/motifs'
import { bookForm as texts } from '../../texts/bookForm'
import CoverMotif from '../atoms/CoverMotif.vue'

defineProps<{
  label: string
  /** The colours of the book, so each motif looks as it would on it. */
  background: string
  motifColor: string
}>()
/** auto when the book gets its motif by itself. */
const motif = defineModel<MotifName | 'auto'>({ required: true })

/** Four to choose between. A book that has another from before shows that one too. */
const FEW: readonly MotifName[] = ['sun', 'waves', 'mountains', 'moon']
const names = computed(() => (motif.value === 'auto' || FEW.includes(motif.value) ? FEW : [...FEW, motif.value]))
</script>

<template>
  <fieldset class="motif-picker">
    <legend>{{ label }}</legend>
    <div class="choices">
      <button type="button" class="automatic" :aria-pressed="motif === 'auto'" @click="motif = 'auto'">
        {{ texts.automatic }}
      </button>
      <button
        v-for="name in names"
        :key="name"
        type="button"
        class="cover"
        :style="{ background }"
        :aria-label="texts.motifs[name]"
        :title="texts.motifs[name]"
        :aria-pressed="motif === name"
        @click="motif = name"
      >
        <CoverMotif :name="name" :color="motifColor" />
      </button>
    </div>
  </fieldset>
</template>

<style scoped>
.motif-picker {
  margin: 0;
  padding: 0;
  border: 0;
}

legend {
  margin-bottom: var(--space-8);
  padding: 0;
  font: var(--text-label);
}

.choices {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-10);
}

.cover {
  flex: none;
  width: 46px;
  height: 66px;
  padding: 0;
  border: 2px solid var(--bg);
  border-radius: 3px var(--radius-book) var(--radius-book) 3px;
  box-shadow: 0 0 0 1.5px var(--line);
  overflow: hidden;
}

.automatic {
  min-height: 44px;
  padding: 0 var(--space-16);
  border: 2px solid var(--bg);
  border-radius: var(--radius-control);
  background: var(--card);
  box-shadow: 0 0 0 1.5px var(--line);
  color: var(--ink);
  font-size: 15px;
}

button[aria-pressed='true'] {
  box-shadow: 0 0 0 3px var(--ink);
}

/* Outside the ring of the chosen one, so both can be seen. */
button:focus-visible {
  outline-offset: 4px;
}

@media (hover: hover) {
  .cover:hover,
  .automatic:hover {
    transform: translateY(-2px);
  }
}
</style>
