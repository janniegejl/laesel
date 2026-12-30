<script setup lang="ts">
import type { Provider } from '../../logic/signInProviders'
import { auth } from '../../texts/auth'

// Signing in with Google or Apple. The two look alike and are as large as each other.
//
// Apple has rules for its button: these words, black on a light page and white on a dark one, letters of 43 % of the
// height, and no smaller than the others. Its logo may only be the file from developer.apple.com/design/resources,
// never one that is drawn here. Until that file is in the project, the button has no logo.
defineProps<{ provider: Provider; disabled?: boolean }>()
const emit = defineEmits<{ click: [event: MouseEvent] }>()
</script>

<template>
  <button type="button" class="provider" :class="provider" :disabled="disabled" @click="emit('click', $event)">
    {{ auth.continueWith[provider] }}
  </button>
</template>

<style scoped>
.provider {
  min-width: 140px;
  max-width: 100%;
  min-height: 44px;
  padding: 0 8%;
  border: 1.5px solid var(--line);
  border-radius: var(--radius-button);
  background: transparent;
  color: var(--ink);
  font: var(--text-provider);
}

.apple {
  border-color: var(--apple);
  background: var(--apple);
  color: var(--on-apple);
}

.provider:disabled {
  opacity: 0.55;
  cursor: default;
}
</style>
