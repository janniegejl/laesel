<script setup lang="ts">
import { computed, useId } from 'vue'
import { rating } from '../../texts/rating'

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
          <span aria-hidden="true">★</span>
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

fieldset {
  margin: 0;
  padding: 0;
  border: 0;
}

legend {
  padding: 0;
  font: var(--text-label);
  overflow-wrap: anywhere;
}

.choices {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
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

/* The outline shows the empty stars, whose own colour is too faint to be found as a button. */
.star {
  color: var(--star-empty);
  font-size: 28px;
  line-height: 1;
  -webkit-text-stroke: 1px var(--muted);
}

.star.given {
  color: var(--star);
  -webkit-text-stroke-color: var(--star);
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
