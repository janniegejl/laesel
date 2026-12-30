<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useId, watch } from 'vue'
import { FLAT, FOLD_EDGE, FOLD_SHADOW, ROLLED, TICK } from '../../design/fold'

// The folded corner of a page, which is the button that saves. It rolls up as a real page when pointed at.
const props = defineProps<{
  /** Read aloud. */
  label: string
  state: keyof typeof TICK
}>()

const id = useId()
const STIFFNESS = 150
const DAMPING = 17
const STEP_S = 0.008

/** 0 is folded flat, 1 is rolled up. */
const curl = ref(0)
let speed = 0
let goal = 0
let frame = 0

function move(to: number) {
  goal = to
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    curl.value = to > 0 ? 1 : 0
    return
  }
  if (frame) return
  let last = performance.now()
  const step = (now: number) => {
    let left = Math.min(0.04, (now - last) / 1000)
    last = now
    for (; left > 0; left -= STEP_S) {
      const time = Math.min(STEP_S, left)
      speed += ((goal - curl.value) * STIFFNESS - speed * DAMPING) * time
      curl.value += speed * time
    }
    if (Math.abs(goal - curl.value) < 0.003 && Math.abs(speed) < 0.02) {
      curl.value = goal
      speed = 0
      frame = 0
      return
    }
    frame = requestAnimationFrame(step)
  }
  frame = requestAnimationFrame(step)
}
watch(
  () => props.state,
  (state) => move(state === 'saved' ? 1 : 0),
)
onBeforeUnmount(() => cancelAnimationFrame(frame))

const list = (...numbers: number[]) => numbers.map((value) => value.toFixed(1)).join(' ')

/** The size of the corner, its tip and the outline of the flap. */
const shape = computed(() => {
  const t = curl.value
  const p = Math.max(0, Math.min(1, t))
  const c = 100 + 22 * t
  const x = 116 - c
  const lift = c * 0.09 * t
  const bend = 9 * t
  const radius = 5 + 4 * p
  const edge = (tipX: number, tipY: number, out: number) =>
    `Q${list(x + bend + lift * 0.35 - out * 0.5, c * 0.55 + out * 0.4, tipX + 0.3, tipY - radius)}` +
    `Q${list(tipX, tipY, tipX + radius, tipY - 0.3)}` +
    `Q${list(116 - c * 0.55 - out * 0.4, c - bend - lift * 0.35 + out * 0.5, 116, c)}`
  const tipX = x + lift
  const tipY = c - lift
  return {
    p,
    flap: `M${list(x, 0)}${edge(tipX, tipY, 0)}Q${list(116 - c / 2 + 4 * t, c / 2 - 4 * t, x, 0)}Z`,
    // Thin layers on top of each other instead of a filter, which is heavy on phones.
    shadows: Array.from({ length: 10 }, (_, index) => {
      const out = ((index + 1) / 10) * (5 + 11 * p)
      return `M${list(x, 0)}${edge(tipX - out * 0.8, tipY + out, out)}Z`
    }),
    from: [116 - c / 2 + 2 * t, c / 2 - 2 * t] as const,
    to: [tipX, tipY] as const,
  }
})
const gradients = computed(() => [
  { key: 'flat', stops: FLAT, opacity: 1 },
  { key: 'rolled', stops: ROLLED, opacity: shape.value.p },
])
</script>

<template>
  <button
    type="submit"
    class="fold-corner"
    :aria-label="label"
    :title="label"
    @pointerenter="move(1)"
    @pointerleave="move(state === 'saved' ? 1 : 0)"
    @focus="move(1)"
    @blur="move(state === 'saved' ? 1 : 0)"
  >
    <svg viewBox="0 0 116 116" aria-hidden="true">
      <defs>
        <linearGradient
          v-for="gradient in gradients"
          :id="`${id}-${gradient.key}`"
          :key="gradient.key"
          gradientUnits="userSpaceOnUse"
          :x1="shape.from[0]"
          :y1="shape.from[1]"
          :x2="shape.to[0]"
          :y2="shape.to[1]"
        >
          <stop v-for="[offset, color] in gradient.stops" :key="offset" :offset="offset" :stop-color="color" />
        </linearGradient>
      </defs>
      <path v-for="(d, index) in shape.shadows" :key="index" :d="d" :fill="FOLD_SHADOW" fill-opacity="0.03" />
      <path
        v-for="gradient in gradients"
        :key="gradient.key"
        :d="shape.flap"
        :fill="`url(#${id}-${gradient.key})`"
        :opacity="gradient.opacity"
        :stroke="FOLD_EDGE"
        stroke-width="0.8"
      />
      <path class="tick" :stroke="TICK[state]" d="M33 71C36.5 73 39 76.5 41 80.5C45 72 50.5 66 58 61" />
    </svg>
  </button>
</template>

<style scoped>
.fold-corner {
  position: absolute;
  top: 0;
  right: 0;
  width: 116px;
  height: 116px;
  padding: 0;
  border: 0;
  background: none;
}

svg {
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;
  pointer-events: none;
}

.tick {
  fill: none;
  stroke-width: 3.4;
  stroke-linecap: round;
  stroke-linejoin: round;
  transition: stroke 0.3s;
}
</style>
