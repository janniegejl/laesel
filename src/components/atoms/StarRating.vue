<script setup lang="ts">
import { computed, useId } from 'vue'
import { rating } from '../../texts/rating'
import { iconParts } from '../../design/icons'

const props = withDefaults(
  defineProps<{
    /** What is rated. Stands over the stars, and is only read aloud when the rating is read-only. */
    label: string
    /** Only shows the rating. Without a rating nothing is shown. */
    readonly?: boolean
  }>(),
  { readonly: false },
)
/** 1 to 5 stars, or 0 for no rating. */
const stars = defineModel<number>({ required: true })

const STARS = [1, 2, 3, 4, 5] as const
const name = useId()
const readAloud = computed(() => `${props.label}: ${rating.outOfFive(stars.value)}`)
</script>

<template>
  <span v-if="readonly && stars > 0" class="shown" role="img" :aria-label="readAloud">
    <span v-for="star in STARS" :key="star" :class="{ given: star <= stars }">★</span>
  </span>
  <!-- Real radio buttons, so the arrow keys work and a screen reader says which one is chosen. -->
  <fieldset v-else-if="!readonly">
    <legend>{{ label }}</legend>
    <div class="choices">
      <span class="stars">
        <label v-for="star in STARS" :key="star" class="star" :class="{ given: star <= stars }">
          <input v-model="stars" type="radio" :name="name" :value="star" :aria-label="rating.outOfFive(star)" />
          <!-- Not AppIcon, which an atom cannot use. The same drawing, so it matches the heart beside it. -->
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path v-for="part in iconParts('star')" :key="part.d" :d="part.d" />
          </svg>
        </label>
      </span>
      <label class="none">
        <input v-model="stars" type="radio" :name="name" :value="0" />
        <span>{{ stars > 0 ? rating.remove : rating.none }}</span>
      </label>
    </div>
  </fieldset>
</template>

<style scoped>
.shown {
  display: inline-block;
  color: var(--star-empty);
  font-size: 16px;
  letter-spacing: 1px;
  white-space: nowrap;
}

.shown .given {
  color: var(--star);
}

/* A box of its own, like the heart's beside it. */
fieldset {
  margin: 0;
  padding: var(--space-8) var(--space-6);
  border: 1.5px solid var(--line);
  border-radius: var(--radius-field);
  background: var(--card);
}

/* Floated, so it stands inside the box and not on its edge. */
legend {
  float: left;
  width: 100%;
  margin-bottom: var(--space-4);
  padding: 0;
  font: var(--text-label);
  text-align: center;
  overflow-wrap: anywhere;
}

.choices {
  clear: both;
}

.choices {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 0 var(--space-10);
}

.stars {
  display: flex;
  flex: none;
}

.star,
.none {
  position: relative;
  display: grid;
  place-items: center;
  min-width: 44px;
  height: 44px;
  border-radius: var(--radius-field);
  cursor: pointer;
}

/* Drawn as the heart beside them is. */
.star {
  color: var(--muted);
}

svg {
  width: 26px;
  height: 26px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.star.given {
  color: var(--star);
}

.given svg {
  fill: currentColor;
}

.none {
  color: var(--muted);
  font: var(--text-small);
}

.none:has(:checked) {
  color: var(--ink);
  font-weight: 600;
}

.star:hover,
.none:hover {
  color: var(--hover);
}

.star:has(:focus-visible),
.none:has(:focus-visible) {
  outline: 3px solid var(--hover);
  outline-offset: -2px;
}

/* The real button lies invisibly on top. */
input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  opacity: 0;
  cursor: inherit;
}
</style>
