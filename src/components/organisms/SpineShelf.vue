<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  useTemplateRef,
  watch,
  type ComponentPublicInstance,
} from 'vue'
import { rainbowSorted } from '../../logic/rainbow'
import { sortBooks } from '../../logic/shelf'
import { oncePerBook, type Reading } from '../../logic/years'
import { bookshelf as texts } from '../../texts/bookshelf'
import AppIcon from '../atoms/AppIcon.vue'
import IconButton from '../atoms/IconButton.vue'
import BookSpine from '../molecules/BookSpine.vue'

const props = defineProps<{
  /** All the readings of the year, in any order. Only the read books stand on the shelf. */
  books: readonly Reading[]
  /** What is shown. When it changes, the shelf starts from its newest book again. */
  year: number | 'all'
  /** By color instead of newest first. */
  isRainbow?: boolean
}>()
const emit = defineEmits<{ open: [id: string] }>()

/** As the old app: the newest stand on the shelf, and the older ones are found in the list below it. */
const MOST = 300
/** The heights of the outlines that stand on an empty shelf. The text is on the one in the middle. */
const OUTLINES = [150, 190, 170, 205, 160, 185, 140, 200, 175]
const MIDDLE = 4
/** So close to an end, in pixels, that there is nothing more to see in that direction. */
const NEAR = 8

const shown = computed(() => {
  // The read ones are chosen first, so a book that is being read again stays from last time.
  const books = oncePerBook(props.books.filter(({ status }) => status === 'read'))
  const newest = sortBooks(books, 'date').slice(0, MOST)
  return props.isRainbow ? rainbowSorted(newest) : newest
})

const shelf = useTemplateRef('shelf')
const back = useTemplateRef<ComponentPublicInstance>('back')
const forward = useTemplateRef<ComponentPublicInstance>('forward')
const hasMoreBefore = ref(false)
const hasMoreAfter = ref(false)

const element = (arrow: ComponentPublicInstance | null) => arrow?.$el as HTMLElement | undefined

/** An arrow that disappears gives the keyboard to the other one. */
async function updateArrows() {
  if (!shelf.value) return
  const { scrollLeft, scrollWidth, clientWidth } = shelf.value
  const wasOnBack = element(back.value)?.matches(':focus')
  const wasOnForward = element(forward.value)?.matches(':focus')
  hasMoreBefore.value = scrollLeft > NEAR
  hasMoreAfter.value = scrollLeft < scrollWidth - clientWidth - NEAR
  await nextTick()
  if (wasOnBack && !hasMoreBefore.value) element(forward.value)?.focus({ preventScroll: true })
  if (wasOnForward && !hasMoreAfter.value) element(back.value)?.focus({ preventScroll: true })
}

const prefersStill = () => matchMedia('(prefers-reduced-motion: reduce)').matches

function scroll(direction: 1 | -1) {
  if (!shelf.value) return
  const { clientWidth } = shelf.value
  const distance = Math.max(clientWidth - 180, clientWidth * 0.6)
  shelf.value.scrollBy({ left: direction * distance, behavior: prefersStill() ? 'auto' : 'smooth' })
}

const observer = new ResizeObserver(() => void updateArrows())
onMounted(() => {
  if (shelf.value) observer.observe(shelf.value)
})
onBeforeUnmount(() => observer.disconnect())
watch(shown, updateArrows, { flush: 'post' })

/** The books of another year come up on the shelf one after another. */
function riseUp(books: Iterable<Element>) {
  Array.from(books)
    .slice(0, 40)
    .forEach((book, index) =>
      book.animate(
        [
          { translate: '0 46px', opacity: 0 },
          { translate: '0 0', opacity: 1 },
        ],
        { duration: 300, delay: index * 9, easing: 'cubic-bezier(.3,.8,.3,1)', fill: 'backwards' },
      ),
    )
}
watch(
  () => props.year,
  () => {
    if (!shelf.value) return
    shelf.value.scrollLeft = 0
    if (!prefersStill()) riseUp(shelf.value.children)
  },
  { flush: 'post' },
)
</script>

<template>
  <div class="spine-shelf" :class="{ 'more-before': hasMoreBefore, 'more-after': hasMoreAfter }">
    <!-- Without role="list", Safari does not say that a list without dots is one. -->
    <ul ref="shelf" class="shelf" role="list" :aria-label="texts.spines.label" @scroll.passive="updateArrows">
      <li v-for="book in shown" :key="`${book.id}-${book.rereadNumber}`">
        <BookSpine :book="book" @open="emit('open', $event)" />
      </li>
      <template v-if="shown.length === 0">
        <li
          v-for="(height, index) in OUTLINES"
          :key="index"
          class="outline"
          :style="{ height: `${height}px` }"
          :aria-hidden="index !== MIDDLE || undefined"
        >
          <span v-if="index === MIDDLE">{{ texts.spines.first }}</span>
        </li>
      </template>
    </ul>
    <IconButton
      v-show="hasMoreBefore"
      ref="back"
      class="arrow back"
      :label="texts.spines.back"
      :tooltip="texts.spines.backTooltip"
      @click="scroll(-1)"
    >
      <AppIcon name="back" />
    </IconButton>
    <IconButton
      v-show="hasMoreAfter"
      ref="forward"
      class="arrow forward"
      :label="texts.spines.forward"
      :tooltip="texts.spines.forwardTooltip"
      @click="scroll(1)"
    >
      <AppIcon name="forward" />
    </IconButton>
  </div>
</template>

<style scoped>
/* Stands on plum, in the top of the page. Where there are more books, the shelf fades out behind the arrow. */
.spine-shelf {
  --fade-from: 44px;
  --fade-to: 130px;
  --before-from: 0px;
  --before-to: 0px;
  --after-from: 0px;
  --after-to: 0px;

  position: relative;
}

.more-before {
  --before-from: var(--fade-from);
  --before-to: var(--fade-to);
}

.more-after {
  --after-from: var(--fade-from);
  --after-to: var(--fade-to);
}

.shelf {
  display: flex;
  align-items: flex-end;
  gap: 5px;
  /* Room for the ring around a book, which would be cut off at the edges. The margins take it back again. */
  min-height: 236px;
  margin: 0 -2px -6px;
  padding: 0 calc(var(--space-4) + 2px) 6px;
  list-style: none;
  mask-image: linear-gradient(
    90deg,
    transparent var(--before-from),
    black var(--before-to),
    black calc(100% - var(--after-to)),
    transparent calc(100% - var(--after-from))
  );
  overflow-x: auto;
  scroll-padding-inline: 90px;
  scrollbar-width: none;
}

/* A book the keyboard has reached near an end must be seen, and so must its ring. */
.shelf:has(:focus-visible) {
  mask-image: none;
}

li {
  flex: none;
}

/* The usual ring is too faint on plum. */
.spine-shelf :focus-visible {
  outline-color: var(--brand-highlight);
}

.outline {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  width: 38px;
  padding: 26px 0 22px;
  border: 2px dashed var(--plum-outline);
  border-radius: 4px 4px 0 0;
  color: var(--on-plum);
  font-size: 13px;
  font-weight: 600;
  line-height: normal;
  white-space: nowrap;
  writing-mode: vertical-rl;
  transform: rotate(180deg);
}

.spine-shelf .arrow {
  --icon-size: 26px;
  --icon-stroke: 2;

  position: absolute;
  z-index: 2;
  top: 50%;
  margin-top: -22px;
  color: var(--on-plum);
}

.back {
  left: 0;
}

.forward {
  right: 0;
}

.arrow :deep(.icon) {
  transition: transform 0.15s;
}

@media (hover: hover) {
  .spine-shelf .arrow:hover {
    color: var(--brand-highlight);
  }
}

@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .back:hover :deep(.icon) {
    transform: translateX(-3px);
  }

  .forward:hover :deep(.icon) {
    transform: translateX(3px);
  }
}

@media (max-width: 600px) {
  .spine-shelf {
    --fade-from: 34px;
    --fade-to: 76px;
  }

  .back {
    left: -8px;
  }

  .forward {
    right: -8px;
  }
}
</style>
