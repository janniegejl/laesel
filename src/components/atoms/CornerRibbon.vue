<script setup lang="ts">
import { computed, useId } from 'vue'

const props = withDefaults(
  defineProps<{
    /** reading is orange, club is plum, and both is orange with a plum edge. */
    kind: 'reading' | 'club' | 'both'
    /** One or two short words. More is cut off at the edge of the cover. */
    label: string
    /** What a click does. With it the ribbon is a button, without it only a mark. */
    actionLabel?: string
  }>(),
  { actionLabel: undefined },
)
const emit = defineEmits<{ click: [event: MouseEvent] }>()

const id = useId()

// Drawn on a cover of 133 x 200. `distance` is from the corner to where the middle of the ribbon meets
// the edges, `start` is where its upper side does, and `end` its lower. The ribbon for both is wider, so it lies lower.
const shape = computed(() => {
  const distance = props.kind === 'both' ? 74 : 67
  const start = distance - 17.7
  const end = distance + (props.kind === 'both' ? 23.4 : 17.7)
  return {
    // What can be clicked: the ribbon, and not the cover on either side of it.
    target: `M${133 - end} 0H${133 - start}L133 ${start}V${end}Z`,
    middle: `translate(${133 - distance / 2} ${distance / 2}) rotate(45)`,
    folds: `M${128 - end} -5L${133 - end} 0H${123 - end}ZM138 ${end + 5}L133 ${end}V${end + 10}Z`,
  }
})
</script>

<!-- Lies over a cover: the element around it must have position: relative and the size of the cover. -->
<template>
  <component
    :is="actionLabel ? 'button' : 'div'"
    class="ribbon"
    :class="kind"
    :type="actionLabel ? 'button' : undefined"
    :role="actionLabel ? undefined : 'img'"
    :aria-label="actionLabel ? `${label}. ${actionLabel}` : label"
    :title="actionLabel"
    @click="actionLabel && emit('click', $event)"
  >
    <svg viewBox="0 0 133 200" aria-hidden="true">
      <defs>
        <clipPath :id="`${id}-cover`"><path d="M0 -5H138V205H0Z" /></clipPath>
        <linearGradient :id="`${id}-shine`" gradientUnits="userSpaceOnUse" x1="-57" x2="57">
          <stop class="edge" />
          <stop class="base" offset=".17" />
          <stop class="shine" offset=".45" />
          <stop class="base" offset=".83" />
          <stop class="edge" offset="1" />
        </linearGradient>
      </defs>
      <path class="folds" :d="shape.folds" />
      <g class="shadow">
        <g class="band" :clip-path="`url(#${id}-cover)`">
          <g :transform="shape.middle">
            <path v-if="kind === 'both'" class="lower-edge" d="M-90 8H90V18.2H-90Z" />
            <path :fill="`url(#${id}-shine)`" d="M-90 -12.5H90V12.5H-90Z" />
            <path class="light-line" d="M-90 -12H90" />
            <path class="dark-line" d="M-90 12H90" />
            <text y="4.2">{{ label }}</text>
          </g>
        </g>
      </g>
      <path v-if="actionLabel" class="target" :d="shape.target" />
    </svg>
  </component>
</template>

<style scoped>
/* Only the ribbon itself can be clicked. The rest of the cover is left to the book underneath. */
.ribbon {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  aspect-ratio: 133 / 200;
  margin: 0;
  padding: 0;
  border: 0;
  background: none;
  pointer-events: none;
}

svg {
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;
}

.reading,
.both {
  --base: var(--ribbon-orange);
  --edge-color: var(--ribbon-orange-edge);
  --shine: var(--ribbon-orange-shine);
  --fold: var(--ribbon-orange-fold);
}

.both {
  --fold: var(--ribbon-plum-fold);
}

.club {
  --base: var(--ribbon-plum);
  --edge-color: var(--ribbon-plum-edge);
  --shine: var(--ribbon-plum-shine);
  --fold: var(--ribbon-plum-fold);
}

.base {
  stop-color: var(--base);
}

.edge {
  stop-color: var(--edge-color);
}

.shine {
  stop-color: var(--shine);
}

.folds {
  fill: var(--fold);
}

.lower-edge {
  fill: var(--ribbon-plum);
}

.light-line {
  stroke: var(--on-ribbon);
  stroke-opacity: 0.35;
}

.dark-line {
  stroke: var(--ribbon-plum-edge);
  stroke-opacity: 0.22;
}

.shadow {
  filter: drop-shadow(var(--shadow-ribbon));
}

text {
  fill: var(--on-ribbon);
  font: var(--text-ribbon);
  text-anchor: middle;
}

.both text {
  font-size: 11.6px;
}

.target {
  fill: none;
  pointer-events: all;
  cursor: pointer;
}

/* The orange one gets darker and not brighter, or its white text would be too faint. */
.club:hover .band {
  filter: brightness(1.18);
}

.both:hover .band {
  filter: brightness(0.9);
}

.ribbon:focus-visible {
  outline-offset: 3px;
  border-radius: var(--radius-book);
}
</style>
