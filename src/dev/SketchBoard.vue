<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watchEffect } from 'vue'
import AppChip from '../components/atoms/AppChip.vue'
import SelectField from '../components/atoms/SelectField.vue'
import { sketches as texts } from '../texts/sketches'
import { listSketches, nameOf, newestSubject, onSketchChange, readable, subjectOf, type Sketch } from './sketchList'

const WIDTHS = { phone: 375, computer: 1280 }
type Width = keyof typeof WIDTHS

const sketches = ref<Sketch[]>()
/** In the address, so it is the same after the page is loaded again. */
const start = new URLSearchParams(location.search)
const subject = ref(start.get('subject') ?? '')
/** The one that is shown alone. Empty for all of them side by side. */
const chosen = ref(start.get('chosen') ?? '')
const width = ref<Width>(start.get('width') === 'computer' ? 'computer' : 'phone')

const ofSubject = computed(() => sketches.value?.filter(({ id }) => subjectOf(id) === subject.value) ?? [])
const subjects = computed(() =>
  [...new Set(sketches.value?.map(({ id }) => subjectOf(id)))].map((value) => ({ value, label: readable(value) })),
)

function showSubject(value: string) {
  subject.value = value
  chosen.value = ''
}
async function look(changed?: string) {
  const known = sketches.value
  sketches.value = await listSketches()
  const newest = newestSubject(sketches.value) ?? ''
  const isNew = known && changed && !known.some(({ id }) => id === changed)
  // She sees what Claude has just made, wherever she was.
  if (ofSubject.value.length === 0 || isNew || (changed && subjectOf(changed) !== subject.value)) showSubject(newest)
  else if (!ofSubject.value.some(({ id }) => id === chosen.value)) chosen.value = ''
}
void look()
onSketchChange((id) => void look(id))
watchEffect(() => {
  document.title = texts.title
  const address = new URLSearchParams({ subject: subject.value, chosen: chosen.value, width: width.value })
  if (sketches.value) history.replaceState(null, '', `?${address.toString()}`)
})

/** A computer is wider than the preview, so it is made smaller and not cut off. */
const place = useTemplateRef('place')
const room = ref(WIDTHS.computer)
const observer = new ResizeObserver(([entry]) => {
  if (entry) room.value = entry.contentRect.width
})
onMounted(() => {
  if (place.value) observer.observe(place.value)
})
onBeforeUnmount(() => {
  observer.disconnect()
})
const wide = computed<Width>(() => (chosen.value ? width.value : 'phone'))
const size = computed(() => {
  const full = WIDTHS[wide.value]
  return { '--width': `${full}px`, '--scale': Math.min(1, room.value / full) }
})
const addressOf = (id: string) => `/sketches?${new URLSearchParams({ sketch: id }).toString()}`
</script>

<template>
  <main ref="place" class="board">
    <h1>{{ readable(subject) || texts.title }}</h1>
    <p v-if="sketches?.length === 0">{{ texts.none }}</p>
    <div v-else-if="sketches" class="choices">
      <SelectField
        v-if="subjects.length > 1"
        :model-value="subject"
        :label="texts.subject"
        :options="subjects"
        @update:model-value="showSubject"
      />
      <AppChip :label="texts.all" :selected="!chosen" @click="chosen = ''" />
      <AppChip
        v-for="{ id } in ofSubject"
        :key="id"
        :label="nameOf(id)"
        :selected="chosen === id"
        @click="chosen = id"
      />
    </div>
    <div v-if="chosen" class="choices">
      <AppChip :label="texts.phone" :selected="width === 'phone'" @click="width = 'phone'" />
      <AppChip :label="texts.computer" :selected="width === 'computer'" @click="width = 'computer'" />
    </div>
    <div class="sketches" :style="size">
      <!-- The names stay the same, so a frame is not loaded again when another is chosen. -->
      <figure v-for="{ id } in ofSubject" v-show="!chosen || chosen === id" :key="id">
        <figcaption v-if="!chosen">{{ nameOf(id) }}</figcaption>
        <div class="screen"><iframe :src="addressOf(id)" :title="nameOf(id)" /></div>
      </figure>
    </div>
  </main>
</template>

<style scoped>
.board {
  display: grid;
  gap: var(--space-16);
  padding: var(--space-16);
}

h1::first-letter {
  text-transform: uppercase;
}

.choices {
  display: flex;
  flex-wrap: wrap;
  align-items: end;
  gap: var(--space-8);
}

.sketches {
  --height: 760px;

  display: flex;
  flex-wrap: wrap;
  gap: var(--space-24);
}

figure {
  margin: 0;
}

figcaption {
  margin-bottom: var(--space-8);
  font: var(--text-button);
}

.screen {
  width: calc(var(--width) * var(--scale));
  height: calc(var(--height) * var(--scale));
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: var(--radius-card);
}

iframe {
  width: var(--width);
  height: var(--height);
  border: 0;
  background: var(--bg);
  transform: scale(var(--scale));
  transform-origin: 0 0;
}
</style>
