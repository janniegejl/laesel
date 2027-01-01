<script setup lang="ts">
// Her own picture of the cover: taken or chosen, cut to the shape of a cover and made small before it is saved.
import { ref } from 'vue'
import { LIMITS } from '../../logic/limits'
import { bookForm } from '../../texts/bookForm'
import AppButton from '../atoms/AppButton.vue'

/** As text, so it can lie in the book. Empty when there is none. */
const photo = defineModel<string>({ required: true })
/** The average colour of a new picture, as #rrggbb, for the spine and the back. */
const emit = defineEmits<{ color: [color: string] }>()

const texts = bookForm.photo
const hasFailed = ref(false)

/** The middle of the picture, as wide and high as a cover. */
function cut(picture: ImageBitmap, width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const paint = canvas.getContext('2d')
  if (!paint) throw new Error('No canvas')
  const scale = Math.max(width / picture.width, height / picture.height)
  const [wide, high] = [picture.width * scale, picture.height * scale]
  paint.drawImage(picture, (width - wide) / 2, (height - high) / 2, wide, high)
  return { canvas, paint }
}

/** Of all the dots: shrinking to a single one only picks a few of them. */
function averageOf(paint: CanvasRenderingContext2D): string {
  const { data } = paint.getImageData(0, 0, paint.canvas.width, paint.canvas.height)
  const sums = [0, 0, 0]
  for (let at = 0; at < data.length; at += 4)
    for (const part of [0, 1, 2]) sums[part] = (sums[part] ?? 0) + (data[at + part] ?? 0)
  const dots = data.length / 4
  return `#${sums
    .map((sum) =>
      Math.round(sum / dots)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`
}

/** A busy picture takes up more, so it is pressed harder until it fits. */
function small(canvas: HTMLCanvasElement): string {
  for (const quality of [0.8, 0.65, 0.5, 0.35]) {
    const text = canvas.toDataURL('image/jpeg', quality)
    if (text.length <= LIMITS.photo) return text
  }
  throw new Error('Too large')
}

async function choose(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  // So that the same file can be chosen again after it has been removed.
  input.value = ''
  if (!file) return
  hasFailed.value = false
  try {
    const picture = await createImageBitmap(file)
    photo.value = small(cut(picture, 320, 480).canvas)
    emit('color', averageOf(cut(picture, 32, 48).paint))
  } catch {
    hasFailed.value = true
  }
}
</script>

<template>
  <div class="photo-picker">
    <label class="pick">
      <input type="file" accept="image/*" @change="choose" />
      <span>{{ photo ? texts.change : texts.take }}</span>
    </label>
    <AppButton v-if="photo" variant="ghost" @click="photo = ''">{{ texts.remove }}</AppButton>
    <p v-if="hasFailed" role="alert">{{ texts.failed }}</p>
  </div>
</template>

<style scoped>
.photo-picker {
  display: grid;
  gap: var(--space-10);
}

.pick {
  position: relative;
  display: grid;
  place-items: center;
  min-height: 52px;
  padding: var(--space-10);
  border: 2px dashed var(--line);
  border-radius: var(--radius-card);
  text-align: center;
}

.pick:focus-within {
  outline: 2px solid var(--selected);
  outline-offset: 2px;
}

input {
  position: absolute;
  inset: 0;
  width: 100%;
  opacity: 0;
  cursor: pointer;
}

p {
  margin: 0;
  color: var(--error);
}
</style>
