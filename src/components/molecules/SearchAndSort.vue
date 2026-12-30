<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, useId, useTemplateRef } from 'vue'
import type { SortOrder } from '../../logic/shelf'
import type { Book } from '../../logic/types'
import { bookshelf as texts } from '../../texts/bookshelf'
import AppChip from '../atoms/AppChip.vue'
import AppIcon from '../atoms/AppIcon.vue'

type StatusFilter = Book['status'] | 'all'

defineProps<{
  /** How many books each filter finds. A book that is read several times counts once in `all`. */
  counts: Readonly<Record<StatusFilter, number>>
  /** Shows the menu with the orders. It is for the books that are read, so only when there are two or more. */
  sortable?: boolean
}>()
const status = defineModel<StatusFilter>('status', { required: true })
const query = defineModel<string>('query', { required: true })
const order = defineModel<SortOrder>('order', { required: true })

const STATUSES = ['all', 'reading', 'read', 'want'] as const
const ORDERS = ['date', 'title', 'author', 'favorite'] as const

const id = useId()
const isOpen = ref(false)
const sorting = useTemplateRef('sorting')
const menuButton = useTemplateRef('menuButton')
const choices = useTemplateRef<HTMLButtonElement[]>('choices')

const moveTo = (index: number) => choices.value?.at(index % ORDERS.length)?.focus({ preventScroll: true })

async function open() {
  isOpen.value = true
  await nextTick()
  moveTo(ORDERS.indexOf(order.value))
}

function close() {
  isOpen.value = false
  menuButton.value?.focus({ preventScroll: true })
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
  <div class="search-and-sort">
    <div class="filters" role="group" :aria-label="texts.filter">
      <AppChip
        v-for="name in STATUSES"
        :key="name"
        :label="texts.status[name]"
        :count="counts[name]"
        :selected="status === name"
        @click="status = name"
      />
    </div>

    <div class="search">
      <AppIcon name="search" :size="20" class="magnifier" />
      <input
        v-model="query"
        type="search"
        autocomplete="off"
        :aria-label="texts.search.label"
        :placeholder="texts.search.placeholder"
      />
    </div>

    <div v-if="sortable" class="sort">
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
        <div v-if="isOpen" :id="`${id}-menu`" class="menu" role="menu" :aria-labelledby="`${id}-label`">
          <button
            v-for="(name, index) in ORDERS"
            :key="name"
            ref="choices"
            type="button"
            role="menuitemradio"
            tabindex="-1"
            :aria-checked="name === order"
            @click="choose(name)"
            @keydown="onKey($event, index)"
          >
            {{ texts.sort.orders[name] }}<AppIcon v-if="name === order" name="check" :size="18" />
          </button>
        </div>
      </div>
    </div>

    <!-- The button that adds a book. -->
    <slot />
  </div>
</template>

<style scoped>
.search-and-sort {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-10);
}

.filters {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-8);
}

.search {
  position: relative;
  flex: 1 1 200px;
}

input,
.pick {
  min-height: 44px;
  border: 1.5px solid var(--line);
  border-radius: var(--radius-pill);
  background: var(--card);
}

input {
  width: 100%;
  padding: var(--space-8) var(--space-16) var(--space-8) var(--space-44);
  text-overflow: ellipsis;
}

input::placeholder {
  color: var(--muted);
  opacity: 1;
}

.magnifier {
  --icon-stroke: 2;

  position: absolute;
  top: 50%;
  left: var(--space-16);
  color: var(--search-icon);
  transform: translateY(-50%);
  pointer-events: none;
}

.sort {
  display: flex;
  flex: none;
  align-items: center;
  gap: var(--space-10);
  color: var(--muted);
  font: var(--text-small);
}

.sorting {
  position: relative;
}

.pick {
  --icon-stroke: 2.4;

  display: flex;
  align-items: center;
  gap: var(--space-8);
  padding: var(--space-8) var(--space-14) var(--space-8) var(--space-18);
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

/* From the left on a phone, where the menu would otherwise reach out of the page. */
@media (max-width: 700px) {
  .sort {
    position: relative;
  }

  .sorting {
    position: static;
  }

  .menu {
    right: auto;
    left: 0;
  }
}

/* On a phone the filters stand on one line and fill it. The text gets a little smaller on the narrowest ones. Only
   with thousands of books there may be too little room, and then the last filter moves down. */
@media (max-width: 480px) {
  .filters {
    gap: var(--space-4);
    width: 100%;
  }

  .filters :deep(.chip) {
    flex: 1 1 auto;
    padding-inline: var(--space-4);
    font-size: clamp(12px, 3.5vw, 16px);
    white-space: nowrap;
  }
}
</style>
