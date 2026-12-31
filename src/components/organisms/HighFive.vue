<script setup lang="ts">
// The donkey gives a finished book a high five. The book is already saved, and nothing waits for this.
import { onBeforeUnmount, onMounted, useTemplateRef } from 'vue'
import type { Book } from '../../logic/types'
import { bookshelf as texts } from '../../texts/bookshelf'
import BookCover from '../molecules/BookCover.vue'

defineProps<{ book: Book }>()
const emit = defineEmits<{ done: [] }>()

// As constants: a fixed address in the template would have to exist when the app is built.
const DONKEY = '/highfive-aesel.svg'
const ARM = '/highfive-arm.svg'
/** As long as the longest animation below. */
const LASTS = 3400
const INTERRUPTS = ['pointerdown', 'wheel', 'touchmove', 'keydown'] as const

/** When the page goes to where it lands: after the dialog is gone, or closing it would go back again. */
const LOOKS = 600
/** When the book leaves the donkey for its place on the shelf, and how long it is on the way. */
const LEAVES = 2300
const FLIGHT = 800
/** The place that is kept for it in the list of books. */
const place = () => document.querySelector('[data-arriving] .stand > *')

const root = useTemplateRef('root')
const done = () => emit('done')
let timer: ReturnType<typeof setTimeout>
let leaving: ReturnType<typeof setTimeout>
let looking: ReturnType<typeof setTimeout>

function showPlace() {
  const goal = place()
  if (goal && typeof goal.scrollIntoView === 'function') goal.scrollIntoView({ block: 'center', behavior: 'smooth' })
}

/** A copy of the cover flies from where it is now, since the donkey's own moves down. */
function fly() {
  const cover = root.value?.querySelector<HTMLElement>('.cover')
  const goal = place()
  if (!cover || !goal) return
  const from = cover.getBoundingClientRect()
  const to = goal.getBoundingClientRect()
  const book = cover.cloneNode(true) as HTMLElement
  Object.assign(book.style, {
    position: 'fixed',
    top: `${from.top}px`,
    left: `${from.left}px`,
    width: `${from.width}px`,
    transformOrigin: 'top left',
    animation: 'none',
  })
  cover.style.visibility = 'hidden'
  root.value?.append(book)
  const move = `translate(${to.left - from.left}px, ${to.top - from.top}px) scale(${to.width / from.width || 1})`
  book.animate([{ transform: 'none' }, { transform: move }], {
    duration: FLIGHT,
    easing: 'cubic-bezier(.45,.05,.35,1)',
    fill: 'forwards',
  })
}
onMounted(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    done()
    return
  }
  timer = setTimeout(done, LASTS)
  leaving = setTimeout(fly, LEAVES)
  looking = setTimeout(showPlace, LOOKS)
  for (const name of INTERRUPTS) addEventListener(name, done, true)
})
onBeforeUnmount(() => {
  clearTimeout(timer)
  clearTimeout(leaving)
  clearTimeout(looking)
  for (const name of INTERRUPTS) removeEventListener(name, done, true)
})
</script>

<template>
  <div ref="root" class="high-five">
    <span class="said" role="status">{{ texts.highFive(book.title) }}</span>
    <div class="stage" aria-hidden="true" inert>
      <div class="cover"><BookCover :book="book" /></div>
      <img class="donkey" :src="DONKEY" alt="" />
      <img class="donkey arm" :src="ARM" alt="" />
      <div class="sparks" />
    </div>
  </div>
</template>

<style scoped>
.high-five {
  position: fixed;
  inset: 0;
  z-index: 50;
  overflow: hidden;
  pointer-events: none;
}

.said {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}

.stage {
  position: absolute;
  right: var(--space-16);
  bottom: -2vh;
  width: min(36vh, 270px, 66vw);
  aspect-ratio: 640 / 900;
  animation: peek 3.4s both;
}

.donkey,
.cover,
.sparks {
  position: absolute;
}

.donkey {
  inset: 0;
  width: 100%;
  height: 100%;
}

.arm {
  transform-origin: 39.4% 60.4%;
  animation: slap 3.4s both;
}

.cover {
  top: 36%;
  left: -24%;
  width: 36%;
  animation: cheer 3.4s both;
}

.sparks {
  top: 38%;
  left: 2%;
  width: 28%;
  aspect-ratio: 1;
  border-radius: 50%;
  background: repeating-conic-gradient(var(--accent) 0 6deg, transparent 6deg 40deg);
  mask: radial-gradient(transparent 55%, black 56%);
  animation: spark 3.4s both;
}

@keyframes peek {
  0%,
  10% {
    transform: translateY(115%);
  }
  24% {
    transform: translateY(-3%);
  }
  28%,
  82% {
    transform: translateY(0);
  }
  96%,
  100% {
    transform: translateY(115%);
  }
}

@keyframes slap {
  0%,
  20% {
    transform: rotate(-70deg);
  }
  31% {
    transform: rotate(0);
  }
  36% {
    transform: rotate(-16deg);
  }
  40% {
    transform: rotate(9deg);
  }
  46%,
  70% {
    transform: rotate(0);
  }
  82%,
  100% {
    transform: rotate(-70deg);
  }
}

@keyframes cheer {
  0% {
    opacity: 0;
    transform: translateY(40%) scale(0.8);
  }
  15%,
  39% {
    opacity: 1;
    transform: none;
  }
  43% {
    transform: translateX(-12%) rotate(-9deg);
  }
  52%,
  66% {
    transform: rotate(0);
  }
  /* Down to the shelf. */
  92%,
  100% {
    opacity: 0;
    transform: translate(-40%, 160%) scale(0.6);
  }
}

@keyframes spark {
  0%,
  39% {
    opacity: 0;
    transform: scale(0.4);
  }
  41% {
    opacity: 1;
  }
  52%,
  100% {
    opacity: 0;
    transform: scale(1.5);
  }
}
</style>
