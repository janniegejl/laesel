<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { namesIn, problemOf, type DogEarDraft, type DogEarKind, type DogEarProblem } from '../../logic/dogEars'
import { LIMITS } from '../../logic/limits'
import type { DogEar, StoredBook } from '../../logic/types'
import { dogEars } from '../../texts/dogEars'
import AppIcon from '../atoms/AppIcon.vue'
import SelectField from '../atoms/SelectField.vue'
import FoldCorner from '../molecules/FoldCorner.vue'
import PaperList from '../molecules/PaperList.vue'

// A page of a book to write on. It is saved with its folded corner, or with Cmd or Ctrl and Enter.
const props = defineProps<{
  books: readonly StoredBook[]
  /** For suggesting names. */
  saved: readonly DogEar[]
  /** A saved one cannot go between a person and the two other kinds. */
  savedKind?: DogEarKind
  /** True for a moment after it is saved, so the corner can roll up. */
  isSaved?: boolean
}>()
const draft = defineModel<DogEarDraft>({ required: true })
const emit = defineEmits<{ save: [] }>()

const texts = dogEars.form
const id = useId()
const KINDS = ['quote', 'note', 'character'] as const
const kinds = computed(() =>
  KINDS.filter((kind) => !props.savedKind || (kind === 'character') === (props.savedKind === 'character')),
)
const bookOptions = computed(() => [
  { value: '', label: texts.chooseBook },
  ...props.books.map(({ id: value, title }) => ({ value, label: title })),
])

/** A field of the draft. */
const field = <Name extends keyof DogEarDraft>(name: Name) =>
  computed({
    get: () => draft.value[name],
    set: (value: DogEarDraft[Name]) => (draft.value = { ...draft.value, [name]: value }),
  })
const bookId = field('bookId')
const text = field('text')
const who = field('name')
const page = field('page')
const kind = field('kind')

const problem = ref<DogEarProblem | null>(null)
function save() {
  problem.value = problemOf(draft.value)
  if (!problem.value) emit('save')
}

const isListOpen = ref(false)
const active = ref(-1)
const names = computed(() =>
  namesIn(draft.value.bookId, props.saved)
    .filter((name) => name.toLocaleLowerCase('da').includes(who.value.trim().toLocaleLowerCase('da')))
    .filter((name) => name !== who.value)
    .map((name) => ({ value: name, label: name })),
)
const isListed = computed(() => isListOpen.value && names.value.length > 0)
function choose(name: string) {
  who.value = name
  isListOpen.value = false
  active.value = -1
}
function moveInList(event: KeyboardEvent) {
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault()
    isListOpen.value = true
    const step = event.key === 'ArrowDown' ? 1 : -1
    active.value = (active.value + step + names.value.length) % Math.max(1, names.value.length)
    return
  }
  const chosen = names.value[active.value]
  if (event.key === 'Enter' && !event.metaKey && !event.ctrlKey && isListed.value && chosen) {
    event.preventDefault()
    choose(chosen.value)
  }
  if (event.key === 'Escape' && isListed.value) {
    event.preventDefault()
    isListOpen.value = false
  }
}

const cornerState = computed(() => {
  if (props.isSaved) return 'saved'
  return text.value || who.value ? 'writing' : 'empty'
})
</script>

<template>
  <form
    class="dog-ear-form"
    novalidate
    @submit.prevent="save"
    @keydown.meta.enter.prevent="save"
    @keydown.ctrl.enter.prevent="save"
  >
    <SelectField v-model="bookId" :label="texts.book" :options="bookOptions" />

    <fieldset class="kinds" :aria-label="texts.kind">
      <label v-for="option in kinds" :key="option">
        <input v-model="kind" type="radio" :name="`${id}-kind`" :value="option" />
        <span>{{ dogEars.kinds[option] }}</span>
      </label>
    </fieldset>

    <div class="paper">
      <AppIcon class="mark" :size="54" :name="kind === 'character' ? 'person' : kind" />

      <div v-if="kind === 'character'" class="who">
        <input
          v-model="who"
          role="combobox"
          autocomplete="off"
          :aria-label="texts.person"
          :placeholder="texts.person"
          :maxlength="LIMITS.shortText"
          :aria-expanded="isListed"
          :aria-controls="`${id}-names`"
          :aria-activedescendant="isListed && active >= 0 ? `${id}-names-${active}` : undefined"
          @focus="isListOpen = true"
          @input="isListOpen = true"
          @blur="isListOpen = false"
          @keydown="moveInList"
        />
        <PaperList
          v-if="isListed"
          :id="`${id}-names`"
          :label="texts.names"
          :items="names"
          :active="active"
          @choose="choose"
        />
      </div>

      <textarea
        v-model="text"
        rows="4"
        :class="kind"
        :aria-label="texts.text[kind]"
        :maxlength="LIMITS.longText"
      ></textarea>

      <div v-if="kind === 'quote'" class="who">
        <input
          v-model="who"
          role="combobox"
          autocomplete="off"
          :aria-label="texts.who"
          :placeholder="texts.who"
          :maxlength="LIMITS.shortText"
          :aria-expanded="isListed"
          :aria-controls="`${id}-names`"
          :aria-activedescendant="isListed && active >= 0 ? `${id}-names-${active}` : undefined"
          @focus="isListOpen = true"
          @input="isListOpen = true"
          @blur="isListOpen = false"
          @keydown="moveInList"
        />
        <PaperList
          v-if="isListed"
          :id="`${id}-names`"
          :label="texts.names"
          :items="names"
          :active="active"
          @choose="choose"
        />
      </div>

      <label class="page-number"
        >{{ texts.page }} <input v-model="page" inputmode="numeric" autocomplete="off"
      /></label>

      <FoldCorner :label="texts.save" :state="cornerState" />
    </div>

    <p v-if="draft.bookId" class="tally">
      {{ texts.inBook(saved.filter((one) => one.bookId === draft.bookId).length) }}
    </p>

    <p v-if="problem" class="error" role="alert">{{ texts.problems[problem] }}</p>
  </form>
</template>

<style scoped>
.dog-ear-form {
  display: grid;
  gap: var(--space-16);
  padding: var(--space-20);
  border-radius: var(--radius-surface);
  background: var(--plum);
  color: var(--on-plum);
}

.tally {
  margin: 0;
  font: var(--text-small);
  text-align: center;
}

.dog-ear-form :focus-visible {
  outline-color: var(--brand-highlight);
}

.dog-ear-form :deep(select) {
  border-color: var(--plum-outline);
  background-color: var(--plum);
  color: var(--on-plum);
}

.kinds {
  display: flex;
  gap: var(--space-8);
  margin: 0;
  padding: 0;
  border: 0;
}

.kinds label {
  position: relative;
  flex: 1;
}

.kinds input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  opacity: 0;
  cursor: pointer;
}

.kinds span {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  border: 1.5px solid var(--plum-outline);
  border-radius: var(--radius-field);
  font: var(--text-button-primary);
}

.kinds input:checked + span {
  border-color: var(--on-plum);
  background: var(--on-plum);
  color: var(--plum-fixed);
}

.kinds input:focus-visible + span {
  outline: 3px solid var(--brand-highlight);
  outline-offset: 2px;
}

/* As light in both themes, as other paper. */
.paper {
  color-scheme: light;

  position: relative;
  display: flex;
  flex-direction: column;
  gap: var(--space-10);
  min-height: 330px;
  padding: var(--space-20) var(--space-20) var(--space-14);
  border-radius: var(--radius-paper) var(--radius-book) var(--radius-book) var(--radius-paper);
  background: var(--paper);
  color: var(--on-accent);
}

.mark {
  width: 54px;
  height: 54px;
  margin-bottom: var(--space-30);
  color: var(--accent);
}

.paper :focus-visible {
  outline-color: var(--paper-accent);
}

textarea {
  flex: 1;
  width: 100%;
  min-height: 120px;
  padding: 0;
  border: 0;
  background: none;
  resize: none;
  field-sizing: content;
  font: var(--text-quote-large);
}

textarea.note,
textarea.character {
  font: var(--text-quote);
}

.who {
  position: relative;
}

.who input {
  width: 100%;
  min-height: 44px;
  padding: 0;
  border: 0;
  border-bottom: 1.5px dashed var(--paper-line);
  background: none;
}

.page-number {
  display: flex;
  align-items: baseline;
  gap: var(--space-6);
  align-self: center;
  color: var(--paper-sheet-muted);
}

.page-number input {
  width: 5ch;
  min-height: 44px;
  border: 0;
  border-bottom: 1.5px dashed var(--paper-line);
  background: none;
  text-align: center;
}

.error {
  margin: 0;
}
</style>
