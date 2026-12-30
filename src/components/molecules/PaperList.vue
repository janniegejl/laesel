<script setup lang="ts">
import { useTemplateRef, watch } from 'vue'

// Suggestions under a text field, on a small sheet of paper. The keyboard stays in the field, which the element
// around both of them takes care of: it tells here which suggestion the arrow keys have reached.
const props = withDefaults(
  defineProps<{
    /** For aria-controls on the field. For aria-activedescendant each suggestion has this id, a hyphen and its number, from 0. */
    id: string
    /** What is suggested. Read aloud. */
    label: string
    /** Each value is there once. The note stands to the right, such as how many books an author has. */
    items: readonly { readonly value: string; readonly label: string; readonly note?: string }[]
    /** The number of the suggestion the arrow keys have reached. -1 for none. */
    active?: number
  }>(),
  { active: -1 },
)
const emit = defineEmits<{ choose: [value: string] }>()

const options = useTemplateRef<HTMLLIElement[]>('options')
watch(
  () => props.active,
  (active) => options.value?.[active]?.scrollIntoView({ block: 'nearest' }),
  { flush: 'post' },
)
</script>

<!-- Lies under the field: the element around both must have position: relative. -->
<template>
  <!-- Without prevent, the field would lose the keyboard before the click has chosen anything. -->
  <ul :id="id" class="paper-list" role="listbox" :aria-label="label" @mousedown.prevent>
    <li
      v-for="(item, index) in items"
      :id="`${id}-${index}`"
      ref="options"
      :key="item.value"
      role="option"
      :aria-selected="index === active"
      @click="emit('choose', item.value)"
    >
      <span>{{ item.label }}</span>
      <small v-if="item.note">{{ item.note }}</small>
    </li>
  </ul>
</template>

<style scoped>
.paper-list {
  position: absolute;
  z-index: 20;
  top: calc(100% + var(--space-4));
  right: 0;
  left: 0;
  max-height: 236px;
  margin: 0;
  padding: var(--space-6) var(--space-8);
  border-radius: 2px 2px 6px 6px;
  background: var(--paper-sheet);
  box-shadow: var(--shadow-paper-list);
  color: var(--paper-sheet-text);
  color-scheme: light;
  list-style: none;
  overflow-y: auto;
  animation: roll-out 0.2s cubic-bezier(0.25, 0.8, 0.35, 1);
}

li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-10);
  min-height: 44px;
  padding: var(--space-10) var(--space-8) var(--space-10) var(--space-10);
  border-bottom: 1px solid var(--paper-sheet-line);
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
  transition: color 0.15s;
}

li:last-child {
  border-bottom: 0;
}

li:hover,
li[aria-selected='true'] {
  color: var(--hover);
}

span,
small {
  overflow-wrap: anywhere;
}

small {
  flex: 0 1 auto;
  max-width: 50%;
  color: var(--paper-sheet-muted);
  font-size: 13px;
  font-weight: 400;
}

@keyframes roll-out {
  from {
    clip-path: inset(0 -30px 100%);
  }

  to {
    clip-path: inset(0 -30px -30px);
  }
}
</style>
