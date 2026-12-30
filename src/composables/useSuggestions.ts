import { computed, ref, useId } from 'vue'

/**
 * A list of suggestions under a text field, moved about in with the arrows while the keyboard stays in the field.
 * Give `attributes` to the field, the events to the element around both, and `id` and `active` to PaperList.
 */
export function useSuggestions(values: () => readonly string[], choose: (value: string) => void) {
  const id = useId()
  const isFocused = ref(false)
  const isDismissed = ref(false)
  const active = ref(-1)
  const isOpen = computed(() => isFocused.value && !isDismissed.value && values().length > 0)

  function pick(value: string) {
    isDismissed.value = true
    active.value = -1
    choose(value)
  }
  function onKey(event: KeyboardEvent) {
    if (!isOpen.value) return
    const count = values().length
    const chosen = values()[active.value]
    if (event.key === 'ArrowDown') active.value = (active.value + 1) % count
    else if (event.key === 'ArrowUp') active.value = active.value <= 0 ? count - 1 : active.value - 1
    else if (event.key === 'Enter' && chosen !== undefined) pick(chosen)
    else if (event.key === 'Escape') isDismissed.value = true
    else return
    // Enter must not save the form, and Escape not close it.
    event.preventDefault()
    event.stopPropagation()
  }

  return {
    id,
    isOpen,
    active,
    pick,
    events: {
      focusin: () => (isFocused.value = true),
      focusout: () => (isFocused.value = false),
      input: () => {
        isDismissed.value = false
        active.value = -1
      },
      keydown: onKey,
    },
    attributes: computed(() => ({
      role: 'combobox' as const,
      'aria-autocomplete': 'list' as const,
      'aria-expanded': isOpen.value,
      'aria-controls': isOpen.value ? id : undefined,
      'aria-activedescendant': isOpen.value && active.value >= 0 ? `${id}-${active.value}` : undefined,
    })),
  }
}
