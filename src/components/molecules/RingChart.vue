<script setup lang="ts">
import { computed } from 'vue'
import { bookkeeping as texts } from '../../texts/bookkeeping'

const props = defineProps<{
  parts: readonly { name: string; count: number; key?: string }[]
}>()
const emit = defineEmits<{ choose: [key: string] }>()

const RADIUS = 40
const AROUND = 2 * Math.PI * RADIUS
const GAP = 2
const COLORS = ['var(--plum-line)', 'var(--accent)', 'var(--book-rose)']

const total = computed(() => props.parts.reduce((sum, { count }) => sum + count, 0))
const slices = computed(() => {
  let at = 0
  const gap = props.parts.length > 1 ? GAP : 0
  return props.parts.map(({ name, count, key }, index) => {
    const length = (count / total.value) * AROUND
    const slice = {
      name,
      count,
      key,
      share: Math.round((count / total.value) * 100),
      color: COLORS[index % COLORS.length] ?? '',
      dashes: `${Math.max(0, length - gap)} ${AROUND}`,
      offset: -at,
    }
    at += length
    return slice
  })
})
</script>

<!-- The list below says the same as the ring, so the ring itself is hidden from screen readers. -->
<template>
  <figure class="ring-chart">
    <div class="ring">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle
          v-for="slice in slices"
          :key="slice.name"
          cx="50"
          cy="50"
          :r="RADIUS"
          :stroke="slice.color"
          :stroke-dasharray="slice.dashes"
          :stroke-dashoffset="slice.offset"
        />
      </svg>
      <p>
        <strong>{{ total }}</strong> {{ texts.genders.total(total) }}
      </p>
    </div>
    <ul>
      <li v-for="slice in slices" :key="slice.name">
        <i :style="{ background: slice.color }" aria-hidden="true"></i>
        <button v-if="slice.key" type="button" @click="emit('choose', slice.key)">{{ slice.name }}</button>
        <span v-else>{{ slice.name }}</span>
        <strong>{{ slice.count }}</strong>
        <span class="share">{{ texts.genders.share(slice.share) }}</span>
      </li>
    </ul>
  </figure>
</template>

<style scoped>
.ring-chart {
  margin: 0;
}

.ring {
  position: relative;
  width: 150px;
  margin: 0 auto var(--space-16);
}

svg {
  display: block;
  transform: rotate(-90deg);
}

circle {
  fill: none;
  stroke-width: 14;
}

p {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  margin: 0;
  color: var(--muted);
  font: var(--text-small);
}

p strong {
  color: var(--ink);
  font: var(--text-number-large);
}

ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

li {
  display: flex;
  align-items: center;
  gap: var(--space-8);
}

button {
  min-height: 36px;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  cursor: pointer;
}

button:hover {
  color: var(--selected);
}

i {
  width: 12px;
  height: 12px;
  border-radius: 3px;
}

li strong {
  margin-left: auto;
}

.share {
  width: 48px;
  color: var(--muted);
  font: var(--text-small);
  text-align: right;
}
</style>
