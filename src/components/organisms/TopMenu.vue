<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useId, useTemplateRef } from 'vue'
import { RouterLink } from 'vue-router'
import { LOGO, LOGO_VIEW_BOX } from '../../design/logo'
import { bookshelf as texts } from '../../texts/bookshelf'
import AppIcon from '../atoms/AppIcon.vue'

defineProps<{
  /** The pages that exist, in this order. The one that is open is marked by itself. Without any, there is no menu. */
  items: readonly { readonly label: string; readonly to: string }[]
  /** A line under the name, such as how many books have been read. */
  lead?: string
}>()
const emit = defineEmits<{
  /**
   * A link was followed, with the page it leads to. Also when that page is open already, so it can start afresh, but
   * not when the link is opened in a new tab or window.
   */
  navigate: [to: string]
}>()

const HOME = '/'

const id = useId()
const header = useTemplateRef('header')
const menuButton = useTemplateRef('menuButton')
/** Only on a phone. On a wider screen the menu is always there. */
const isOpen = ref(false)

function follow({ metaKey, ctrlKey, shiftKey, altKey }: MouseEvent, to: string) {
  if (metaKey || ctrlKey || shiftKey || altKey) return
  isOpen.value = false
  emit('navigate', to)
}

function closeFromOutside({ target }: MouseEvent) {
  if (!(target instanceof Node && header.value?.contains(target))) isOpen.value = false
}
function closeWithEscape({ key }: KeyboardEvent) {
  if (key !== 'Escape' || !isOpen.value) return
  isOpen.value = false
  menuButton.value?.focus()
}
onMounted(() => {
  // Before the button gets the click: afterwards the icon that was pressed is replaced, and no longer in the header.
  document.addEventListener('click', closeFromOutside, { capture: true })
  document.addEventListener('keydown', closeWithEscape)
})
onBeforeUnmount(() => {
  document.removeEventListener('click', closeFromOutside, { capture: true })
  document.removeEventListener('keydown', closeWithEscape)
})
</script>

<!-- The name is the only h1 on a page, so the title of the page itself is an h2. -->
<template>
  <header class="top-menu">
    <div class="inside">
      <div ref="header" class="top">
        <div>
          <h1>
            <RouterLink :to="HOME" class="name" :aria-label="texts.menu.home" @click="follow($event, HOME)">
              <svg :viewBox="LOGO_VIEW_BOX" aria-hidden="true">
                <path v-for="{ d, part } in LOGO" :key="d" :d="d" :class="part" />
              </svg>
            </RouterLink>
          </h1>
          <p v-if="lead" class="lead">{{ lead }}</p>
        </div>
        <button
          v-if="items.length > 0"
          ref="menuButton"
          type="button"
          class="toggle"
          :aria-label="isOpen ? texts.menu.close : texts.menu.open"
          :aria-expanded="isOpen"
          :aria-controls="`${id}-menu`"
          @click="isOpen = !isOpen"
        >
          <AppIcon :name="isOpen ? 'close' : 'menu'" />
        </button>
        <nav
          v-if="items.length > 0"
          :id="`${id}-menu`"
          class="menu"
          :class="{ open: isOpen }"
          :aria-label="texts.menu.label"
        >
          <div class="links">
            <RouterLink v-for="{ label, to } in items" :key="to" :to="to" class="link" @click="follow($event, to)">{{
              label
            }}</RouterLink>
          </div>
        </nav>
      </div>
      <!-- The shelf with the spines. -->
      <div v-if="$slots.default" class="shelf"><slot /></div>
    </div>
    <div class="board" />
  </header>
</template>

<style scoped>
.top-menu {
  /* The plum goes on below the board, as far as it reaches above the name. */
  padding-bottom: clamp(24px, 4vw, 48px);
  background: var(--plum);
  color: var(--on-plum);
}

/* The usual ring is too faint on plum. */
.top-menu :focus-visible {
  outline-color: var(--brand-highlight);
}

.inside {
  max-width: calc(1240px + 2 * max(5vw, 16px));
  margin-inline: auto;
  padding: clamp(24px, 4vw, 48px) max(5vw, 16px) 0;
}

.top {
  position: relative;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-12) var(--space-24);
}

h1 {
  font: var(--text-app-title);
}

.name {
  display: flex;
  align-items: center;
  width: fit-content;
  min-height: max(1.5em, 44px);
}

.name svg {
  display: block;
  flex: none;
  width: auto;
  height: 1.4em;
  margin-left: -0.05em;
  aspect-ratio: 2350 / 900;
  overflow: visible;
}

.letter {
  fill: var(--logo);
}

.innerEar {
  fill: var(--book-rose);
}

.fold {
  fill: var(--accent);
}

.lead {
  max-width: 60ch;
  margin: var(--space-6) 0 0;
  color: var(--on-plum-muted);
  overflow-wrap: anywhere;
}

.links {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-6);
}

.link {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding: var(--space-10) var(--space-16);
  border-radius: var(--radius-control);
  color: var(--on-plum);
  font: var(--text-menu);
  text-decoration: none;
  overflow-wrap: anywhere;
}

.link[aria-current='page'] {
  background: var(--on-plum);
  color: var(--plum-fixed);
}

.toggle {
  display: none;
}

.shelf {
  margin-top: 28px;
}

.board {
  height: 14px;
  border-top: 3px solid var(--plum-line);
  background: var(--plum-deep);
}

/* On a phone three lines beside the name fold the menu out, and the shelf moves down. */
@media (max-width: 700px) {
  .toggle {
    --icon-size: 28px;
    --icon-stroke: 2;

    position: absolute;
    top: calc(clamp(32px, 5vw, 48px) * 0.75 - 22px);
    right: -8px;
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
  }

  .menu {
    display: grid;
    grid-template-rows: 0fr;
    width: 100%;
    margin-top: calc(-1 * var(--space-16));
    visibility: hidden;
    transition:
      grid-template-rows 0.32s ease,
      margin-top 0.32s ease,
      visibility 0s 0.32s;
  }

  .menu.open {
    grid-template-rows: 1fr;
    margin-top: var(--space-8);
    visibility: visible;
    transition-delay: 0s;
  }

  .links {
    display: grid;
    gap: 0;
    min-height: 0;
    overflow: hidden;
  }

  .link {
    padding: 13px 0;
    border-top: 1px solid var(--plum-line);
    border-radius: 0;
    font: 600 27px/1.1 var(--font-title);
  }

  .link:last-child {
    border-bottom: 1px solid var(--plum-line);
  }

  .link[aria-current='page'] {
    background: none;
    color: var(--brand-highlight);
  }

  /* Inside the line, as the menu cuts off what is outside it. */
  .link:focus-visible {
    outline-offset: -3px;
  }
}

@media (hover: hover) {
  .link:not([aria-current='page']):hover {
    color: var(--brand-highlight);
  }
}
</style>
