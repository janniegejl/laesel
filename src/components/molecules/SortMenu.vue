<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, useId, useTemplateRef } from 'vue'
import type { SortOrder } from '../../logic/shelf'
import { bookshelf as texts } from '../../texts/bookshelf'
import AppIcon from '../atoms/AppIcon.vue'

// For the books that are read. Stands beside their heading, in the slot `actions` of BookShelf, when there are two or
// more to sort.
const order = defineModel<SortOrder>({ required: true })
/** How the shelf at the top is sorted, which the last line of the menu changes. */
const rainbow = defineModel<boolean>('rainbow', { default: false })

const ORDERS = ['date', 'title', 'author', 'favorite'] as const

const id = useId()
const isOpen = ref(false)
const sorting = useTemplateRef('sorting')
const menuButton = useTemplateRef('menuButton')
const menu = useTemplateRef('menu')

/** The orders and then the line about the shelf. */
const moveTo = (index: number) =>
  Array.from(menu.value?.querySelectorAll('button') ?? [])
    .at(index % (ORDERS.length + 1))
    ?.focus({ preventScroll: true })

async function open() {
  isOpen.value = true
  await nextTick()
  moveTo(ORDERS.indexOf(order.value))
}

function close() {
  isOpen.value = false
  menuButton.value?.focus({ preventScroll: true })
}

function toggleRainbow() {
  rainbow.value = !rainbow.value
  close()
}

function choose(chosen: SortOrder) {
  order.value = chosen
  close()
}

/** The keys in the menu, with the number of the order that has the keyboard. Enter and space click by themselves. */
const KEYS: Readonly<Record<string, (index: number) => void>> = {
  ArrowDown: (index) => moveTo(index + 1),
  ArrowUp: (index) => moveTo(index - 1),
  Home: () => moveTo(0),
  End: () => moveTo(-1),
  Escape: close,
}

function onKey(event: KeyboardEvent, index: number) {
  // Closes and lets the browser move on from the button.
  if (event.key === 'Tab') close()
  const action = KEYS[event.key]
  if (!action) return
  event.preventDefault()
  action(index)
}

/** A click beside the menu closes it, and the keyboard stays where the click has put it. */
function closeFromOutside({ target }: MouseEvent) {
  if (!(target instanceof Node && sorting.value?.contains(target))) isOpen.value = false
}
onMounted(() => document.addEventListener('click', closeFromOutside))
onBeforeUnmount(() => document.removeEventListener('click', closeFromOutside))
</script>

<template>
  <div class="sort">
    <span :id="`${id}-label`">{{ texts.sort.label }}</span>
    <div ref="sorting" class="sorting">
      <button
        :id="`${id}-button`"
        ref="menuButton"
        type="button"
        class="pick"
        aria-haspopup="menu"
        :aria-expanded="isOpen"
        :aria-controls="isOpen ? `${id}-menu` : undefined"
        :aria-labelledby="`${id}-label ${id}-button`"
        @click="isOpen ? close() : open()"
      >
        {{ texts.sort.orders[order] }}<AppIcon name="chevronDown" :size="18" />
      </button>
      <div v-if="isOpen" :id="`${id}-menu`" ref="menu" class="menu" role="menu" :aria-labelledby="`${id}-label`">
        <button
          v-for="(name, index) in ORDERS"
          :key="name"
          type="button"
          role="menuitemradio"
          tabindex="-1"
          :aria-checked="name === order"
          @click="choose(name)"
          @keydown="onKey($event, index)"
        >
          {{ texts.sort.orders[name] }}<AppIcon v-if="name === order" name="check" :size="18" />
        </button>
        <button
          type="button"
          role="menuitem"
          tabindex="-1"
          class="shelf-order"
          @click="toggleRainbow"
          @keydown="onKey($event, ORDERS.length)"
        >
          {{ rainbow ? texts.sort.newestOnShelf : texts.sort.rainbow }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.menu .shelf-order {
  border-top: 1px solid var(--line);
  white-space: nowrap;
}

/* Always to the right, also on a line of its own: the menu is wider than its button and reaches out to the left. */
.sort {
  display: flex;
  flex: none;
  align-items: center;
  gap: var(--space-10);
  color: var(--muted);
  font: var(--text-small);
  margin-left: auto;
}

.sorting {
  position: relative;
}

.pick {
  --icon-stroke: 2.4;

  display: flex;
  align-items: center;
  gap: var(--space-8);
  min-height: 44px;
  padding: var(--space-8) var(--space-14) var(--space-8) var(--space-18);
  border: 1.5px solid var(--line);
  border-radius: var(--radius-pill);
  background: var(--card);
  color: inherit;
}

.pick:hover {
  color: var(--hover);
}

.pick .icon {
  color: var(--search-icon);
}

/* A small sheet of paper, as PaperList. */
.menu {
  position: absolute;
  z-index: 20;
  top: calc(100% + var(--space-4));
  right: 0;
  width: 250px;
  padding: var(--space-8);
  border-radius: 2px 2px 6px 6px;
  background: var(--paper-sheet);
  box-shadow: var(--shadow-paper-list);
  color: var(--paper-sheet-text);
  color-scheme: light;
}

.menu button {
  --icon-stroke: 2.2;

  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-10);
  width: 100%;
  min-height: 44px;
  padding: var(--space-8) var(--space-10);
  border: 0;
  background: none;
  color: inherit;
  text-align: left;
  transition: color 0.15s;
}

.menu button:is(:hover, :focus-visible, [aria-checked='true']) {
  color: var(--hover);
}

.menu button[aria-checked='true'] {
  font-weight: 600;
}
</style>
