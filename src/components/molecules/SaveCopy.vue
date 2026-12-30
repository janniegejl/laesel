<script setup lang="ts">
import { account as texts } from '../../texts/account'
import AppButton from '../atoms/AppButton.vue'
import AppIcon from '../atoms/AppIcon.vue'

defineProps<{
  /** How it went the last time. Null before that. */
  outcome: { message: string; details: string; isError: boolean } | null
}>()
const emit = defineEmits<{ save: [] }>()
</script>

<template>
  <div class="save-copy">
    <AppButton variant="ghost" @click="emit('save')"><AppIcon name="download" />{{ texts.copy.save }}</AppButton>
    <!-- On the page all the time, so what comes in it is read aloud. -->
    <div role="status">
      <p v-if="outcome" :class="{ error: outcome.isError }">{{ outcome.message }}</p>
      <p v-if="outcome?.details">{{ outcome.details }}</p>
    </div>
  </div>
</template>

<style scoped>
p {
  margin: var(--space-8) 0 0;
}

.error {
  color: var(--error);
}
</style>
