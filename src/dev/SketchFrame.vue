<script setup lang="ts">
import { onErrorCaptured, ref, shallowRef, type Component } from 'vue'
import { sketches as texts } from '../texts/sketches'
import { onSketchChange } from './sketchList'

// One sketch, alone in its frame, so its styles and mistakes reach none of the others.
const props = defineProps<{ load: () => Promise<{ default: Component }> }>()

const sketch = shallowRef<Component>()
const isBroken = ref(false)
function fail(error: unknown) {
  // For Claude, who builds it.
  console.error(error)
  isBroken.value = true
}
props.load().then((found) => {
  sketch.value = found.default
}, fail)
onErrorCaptured((error, _component, where) => {
  // A button that does not work yet is no reason to take the picture away.
  if (/handler|watcher/.test(where)) console.error(error)
  else fail(error)
  return false
})
// One that works is changed in place.
onSketchChange(() => {
  if (isBroken.value) location.reload()
})
</script>

<template>
  <p v-if="isBroken" class="unfinished" role="status">{{ texts.unfinished }}</p>
  <component :is="sketch" v-else-if="sketch" />
</template>

<style scoped>
.unfinished {
  margin: 0;
  padding: var(--space-48) var(--space-16);
  color: var(--muted);
  text-align: center;
}
</style>
