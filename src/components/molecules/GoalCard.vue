<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { LIMITS } from '../../logic/limits'
import { bookkeeping } from '../../texts/bookkeeping'

const props = defineProps<{
  year: number
  read: number
  goal: number
}>()
const emit = defineEmits<{ change: [goal: number] }>()

const texts = bookkeeping.goal
const id = useId()
const typed = ref(String(props.goal))
watch(
  () => [props.goal, props.year],
  () => (typed.value = String(props.goal)),
)
const share = computed(() => Math.min(100, Math.round((props.read / props.goal) * 100)))

/** Anything that is not a whole number within the limits puts the old goal back. */
function commit() {
  const goal = Number(typed.value)
  const isGoal = Number.isInteger(goal) && goal >= LIMITS.goal.min && goal <= LIMITS.goal.max
  if (!isGoal) typed.value = String(props.goal)
  else if (goal !== props.goal) emit('change', goal)
}
</script>

<template>
  <div class="goal-card">
    <p class="reached">{{ texts.reached(read, goal) }}</p>
    <p class="about">{{ texts.readIn(year) }}</p>
    <div class="track" aria-hidden="true"><i :style="{ width: `${share}%` }"></i></div>
    <div class="set">
      <label :for="id">{{ texts.label(year) }}</label>
      <input :id="id" v-model="typed" inputmode="numeric" autocomplete="off" @change="commit" @keydown.enter="commit" />
      <span>{{ texts.unit }}</span>
    </div>
  </div>
</template>

<style scoped>
.goal-card {
  height: 100%;
  padding: var(--space-18) var(--space-20);
  border-radius: var(--radius-card);
  background: var(--plum);
  color: var(--on-plum);
}

p {
  margin: 0;
}

.reached {
  font: var(--text-number-large);
}

.about {
  font: var(--text-small);
}

.track {
  height: 10px;
  margin: var(--space-16) 0 var(--space-12);
  overflow: hidden;
  border-radius: var(--radius-pill);
  background: var(--plum-outline);
}

.track i {
  display: block;
  height: 100%;
  background: var(--accent);
}

.set {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-8);
  font: var(--text-small);
}

input {
  width: 84px;
  min-height: 40px;
  padding: var(--space-4) var(--space-10);
  border: 0;
  border-radius: 8px;
  background: var(--paper);
  color: var(--paper-sheet-text);
}

.goal-card :focus-visible {
  outline-color: var(--brand-highlight);
}
</style>
