<script setup lang="ts">
// The stars and, set apart from them, the heart. No boxes around either.
import AppIcon from '../atoms/AppIcon.vue'
import StarRating from '../atoms/StarRating.vue'

defineProps<{
  label: string
  favoriteLabel: string
  /** The place says what the stars are, so the name is only read aloud. */
  isLabelHidden?: boolean
}>()
/** 1 to 5 stars, or 0 for no rating. */
const stars = defineModel<number>('stars', { required: true })
const favorite = defineModel<boolean>('favorite', { required: true })
</script>

<template>
  <div class="rating-row">
    <StarRating v-model="stars" :label="label" :class="{ unnamed: isLabelHidden }" />
    <label class="heart">
      <input v-model="favorite" type="checkbox" />
      <AppIcon name="heart" :size="26" :filled="favorite" />
      <span>{{ favoriteLabel }}</span>
    </label>
  </div>
</template>

<style scoped>
.rating-row {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
}

/* Between two stars are 18px of air, so the heart gets 18px more than that. */
.heart {
  position: relative;
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  margin-left: var(--space-18);
  border-radius: var(--radius-field);
  color: var(--muted);
  cursor: pointer;
}

.heart:hover {
  color: var(--hover);
}

.heart:has(:focus-visible) {
  outline: 3px solid var(--hover);
  outline-offset: -2px;
}

input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  opacity: 0;
  cursor: inherit;
}

/* Read aloud, and not seen. */
.unnamed :deep(legend),
span {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
</style>
