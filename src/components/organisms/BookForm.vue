<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, useId, useTemplateRef, watch } from 'vue'
import {
  changesToSave,
  chooseStatus,
  customGenreOf,
  customGenreValue,
  DATES,
  draftToKeep,
  findProblems,
  isDraftDirty,
  newDraft,
  settleDates,
  switchYear,
  writeDate,
  type BookDraft,
  type FormField,
  type FormProblems,
} from '../../logic/bookForm'
import { coverLook } from '../../logic/covers'
import { isOnlyYear, type DateField } from '../../logic/dates'
import type { StoredBook } from '../../logic/types'
import { bookForm as texts, genreNames } from '../../texts/bookForm'
import { bookshelf } from '../../texts/bookshelf'
import AppButton from '../atoms/AppButton.vue'
import AppIcon from '../atoms/AppIcon.vue'
import IconButton from '../atoms/IconButton.vue'
import OptionToggle from '../atoms/OptionToggle.vue'
import SelectField from '../atoms/SelectField.vue'
import StarRating from '../atoms/StarRating.vue'
import TextField from '../atoms/TextField.vue'
import BookCover from '../molecules/BookCover.vue'
import ColorPicker from '../molecules/ColorPicker.vue'
import ConfirmDialog from '../molecules/ConfirmDialog.vue'
import MotifPicker from '../molecules/MotifPicker.vue'

// One form is for one book from beginning to end. Give it a new key for another book.
const props = defineProps<{
  /** The stored book, looked up by its id. Leave it out for a new one. */
  book?: StoredBook
  /** YYYY-MM-DD. */
  today: string
  /** How many dog-ears are deleted together with the book. She is told before she says yes. */
  dogEarCount: number
  /** From `cancel`, to open the form again with everything she wrote. */
  draft?: BookDraft
}>()
const emit = defineEmits<{
  /** Only the fields that are different from the stored book. One she has emptied is undefined. */
  save: [changes: Partial<StoredBook>]
  /** She has said yes to deleting the book. */
  remove: []
  /** Read it again. Only when nothing waits to be saved. */
  readAgain: []
  /** Dirty when there is something that would be lost. */
  cancel: [isDirty: boolean, draft: BookDraft]
}>()

// The form stays as it was opened. This is only for knowing what is stored when she saves, and it is kept if the
// book disappears on another device: this must not become the form for a new book.
const stored = shallowRef(props.book)
watch(
  () => props.book,
  (book) => {
    // Missing when the form was opened again with a draft, and now back.
    const isBack = !stored.value && !current.value.isNew
    if (book && (isBack || book.id === stored.value?.id)) stored.value = book
  },
)
const start = props.draft ?? newDraft(props.book, props.today)
const current = ref<BookDraft>({ ...start, values: { ...start.values } })
const values = computed(() => current.value.values)

const form = useTemplateRef<HTMLFormElement>('form')
const inputOf = (field: FormField) => form.value?.elements.namedItem(field) as HTMLInputElement | null

/** Dates that are only half written. The browser gives them as empty, so they would be deleted without a word. */
const unfinished = ref<DateField[]>([])
const isHalf = (field: DateField) => inputOf(field)?.validity.badInput ?? false
function lookAtDates() {
  unfinished.value = DATES.filter(isHalf)
  current.value = settleDates(current.value, unfinished.value)
}

const problems = computed<FormProblems>(() => ({
  ...findProblems(current.value, props.today),
  ...(values.value.status !== 'want' &&
    Object.fromEntries(unfinished.value.map((field) => [field, { kind: 'unfinished-date' }]))),
}))
/** Nobody is told that a field is wrong before they have left it or tried to save. */
const checked = ref(new Set<FormField>())
const errorOf = (
  field: 'title' | 'author' | 'country' | 'pages' | 'currentPage' | 'started' | 'finished' | 'summary' | 'review',
) => {
  const problem = problems.value[field]
  return problem && checked.value.has(field) ? texts.problem(texts[field], problem) : ''
}
function check(field: FormField) {
  lookAtDates()
  checked.value.add(field)
}
/** The two dates are judged together. An empty year is not wrong until she tries to save. */
function checkDates() {
  check('started')
  if (!values.value.knowsOnlyYear || values.value.finished) check('finished')
}

async function submit() {
  lookAtDates()
  const wrong = Object.keys(problems.value) as FormField[]
  if (wrong.length === 0) {
    emit('save', changesToSave(current.value, stored.value))
    return
  }
  checked.value = new Set(Object.keys(values.value) as FormField[])
  await nextTick()
  // The first one in the form, which is not always the first one found.
  const first = [...(form.value?.elements ?? [])].find((element) =>
    wrong.includes(element.getAttribute('name') as FormField),
  )
  if (!(first instanceof HTMLElement)) return
  first.focus()
  first.scrollIntoView({ block: 'center' })
}

function write(field: DateField, value: string) {
  current.value = writeDate(current.value, field, value, isHalf(field))
  lookAtDates()
}
function choose(status: string) {
  lookAtDates()
  const when = { today: props.today, unfinished: unfinished.value }
  current.value = chooseStatus(current.value, status as StoredBook['status'], when)
}
async function changeYear() {
  lookAtDates()
  current.value = switchYear(current.value, unfinished.value)
  checked.value.delete('finished')
  await nextTick()
  lookAtDates()
  inputOf('finished')?.focus()
}
const canReadAgain = computed(
  () => stored.value?.status === 'read' && !isDraftDirty(draftToKeep(current.value, unfinished.value)),
)
const startedId = useId()
const startedYear = computed(() => (isOnlyYear(values.value.started) ? values.value.started : ''))

/** What would be lost if the form went away now. Changes nothing for her. */
const readDraft = () => {
  lookAtDates()
  const draft = draftToKeep(current.value, unfinished.value)
  return { isDirty: isDraftDirty(draft) || unfinished.value.length > 0, draft }
}
const cancel = () => {
  const { isDirty, draft } = readDraft()
  emit('cancel', isDirty, draft)
}
defineExpose({ cancel, readDraft })

const isAsking = ref(false)
/** The dialog gives the keyboard back to the button, which a click with the mouse does not put it on here. */
function ask({ currentTarget }: MouseEvent) {
  if (currentTarget instanceof HTMLElement) currentTarget.focus()
  isAsking.value = true
}
function remove() {
  isAsking.value = false
  emit('remove')
}

const showsPage = computed(() => values.value.status === 'reading' || errorOf('currentPage') !== '')

const toOptions = <Value extends string>(names: Readonly<Record<Value, string>>) =>
  (Object.entries(names) as [Value, string][]).map(([value, label]) => ({ value, label }))
const statuses = (['want', 'reading', 'read'] as const).map((value) => ({ value, label: bookshelf.status[value] }))
const genders = toOptions(texts.authorGenders)
/** With the user's own words from before the list, as long as the book or the form has them. */
const genres = computed(() => {
  const { genre, customGenre } = stored.value ?? {}
  const own = customGenreOf(values.value.genre) ?? (genre === 'other' ? customGenre : undefined)
  return [
    ...toOptions({ ...genreNames, '': texts.chooseGenre }),
    ...(own === undefined ? [] : [{ value: customGenreValue(own), label: own }]),
  ]
})

/** As a wish, because only those are drawn without an empty heart to fill in. */
const preview = computed(() => ({
  id: '',
  status: 'want' as const,
  title: values.value.title.trim() || texts.title,
  author: values.value.author.trim(),
  color: values.value.color,
  motif: values.value.motif,
  rating: values.value.rating,
  isAudiobook: values.value.isAudiobook,
  isFavorite: values.value.isFavorite,
}))
const look = computed(() => coverLook(preview.value))
</script>

<!-- Give it an id, and a button elsewhere with type="submit" and that id as its form can save it. -->
<template>
  <form ref="form" class="book-form" novalidate @submit.prevent="submit">
    <TextField
      v-model="values.title"
      name="title"
      :label="texts.title"
      :error="errorOf('title')"
      autocomplete="off"
      required
    />
    <TextField
      v-model="values.author"
      name="author"
      :label="texts.author"
      :error="errorOf('author')"
      autocomplete="off"
      @blur="check('author')"
    />
    <div class="two">
      <TextField
        v-model="values.country"
        name="country"
        :label="texts.country"
        :error="errorOf('country')"
        autocomplete="off"
        @blur="check('country')"
      />
      <SelectField v-model="values.authorGender" :label="texts.authorGender" :options="genders" />
    </div>

    <div class="look">
      <div inert aria-hidden="true"><BookCover :book="preview" /></div>
      <ColorPicker v-model="values.color" :label="texts.color" />
    </div>
    <MotifPicker
      v-model="values.motif"
      :label="texts.motif"
      :background="look.background"
      :motif-color="look.motifColor"
    />

    <SelectField :model-value="values.status" :label="texts.status" :options="statuses" @update:model-value="choose" />
    <StarRating v-model="values.rating" :label="texts.rating" />
    <div class="options">
      <OptionToggle v-model="values.isFavorite" :label="texts.favorite">
        <template #icon="{ checked: isOn }"><AppIcon name="heart" :filled="isOn" /></template>
      </OptionToggle>
      <OptionToggle v-model="values.isAudiobook" :label="texts.audiobook">
        <template #icon><AppIcon name="audiobook" /></template>
      </OptionToggle>
      <OptionToggle v-model="values.isBookClub" :label="texts.bookClub">
        <template #icon><AppIcon name="bookClub" /></template>
      </OptionToggle>
      <OptionToggle v-model="values.readBefore" :label="texts.readBefore">
        <template #icon><AppIcon name="restart" /></template>
      </OptionToggle>
    </div>

    <!-- Only when nothing waits to be saved, since the form is left. -->
    <AppButton v-if="canReadAgain" variant="ghost" @click="emit('readAgain')">{{ texts.readAgain }}</AppButton>

    <!-- Not type="number": there the browser gives "312,5" and "abc" as empty, and the number would be deleted. -->
    <div class="two">
      <TextField
        v-model="values.pages"
        name="pages"
        :label="texts.pages"
        :error="errorOf('pages')"
        inputmode="numeric"
        autocomplete="off"
        @blur="check('pages')"
      />
      <TextField
        v-if="showsPage"
        v-model="values.currentPage"
        name="currentPage"
        :label="texts.currentPage"
        :error="errorOf('currentPage')"
        inputmode="numeric"
        autocomplete="off"
        @blur="check('currentPage')"
      />
    </div>
    <SelectField v-model="values.genre" :label="texts.genre" :options="genres" />

    <!-- Hidden and not taken away, so a half written date is still known when it is shown again. -->
    <div v-show="values.status !== 'want'" class="dates">
      <div class="two">
        <div>
          <TextField
            :model-value="startedYear ? '' : values.started"
            name="started"
            type="date"
            max="9999-12-31"
            :label="texts.started"
            :error="errorOf('started')"
            :aria-describedby="startedYear ? startedId : undefined"
            @update:model-value="write('started', $event)"
            @blur="checkDates"
          />
          <p v-if="startedYear" :id="startedId" class="year">{{ texts.startedIn(startedYear) }}</p>
        </div>
        <TextField
          :model-value="values.finished"
          name="finished"
          :type="values.knowsOnlyYear ? 'text' : 'date'"
          :max="values.knowsOnlyYear ? undefined : '9999-12-31'"
          :inputmode="values.knowsOnlyYear ? 'numeric' : undefined"
          :placeholder="values.knowsOnlyYear ? texts.yearExample : undefined"
          autocomplete="off"
          :label="texts.finished"
          :error="errorOf('finished')"
          @update:model-value="write('finished', $event)"
          @blur="checkDates"
        />
      </div>
      <!-- As with the buttons at the bottom, an error must not move it away while it is pressed. -->
      <button type="button" class="switch" @mousedown.prevent @click="changeYear">
        {{ values.knowsOnlyYear ? texts.wholeDate : texts.onlyYear }}
      </button>
    </div>

    <TextField
      v-model="values.summary"
      name="summary"
      multiline
      rows="5"
      :label="texts.summary"
      :placeholder="texts.summaryQuestion"
      :error="errorOf('summary')"
      @blur="check('summary')"
    />
    <TextField
      v-model="values.review"
      name="review"
      multiline
      rows="5"
      :label="texts.review"
      :placeholder="texts.reviewQuestion"
      :error="errorOf('review')"
      @blur="check('review')"
    />

    <!-- Pressing a button must not first leave the field: an error that shows up would move the button away. -->
    <div class="actions" @mousedown.prevent>
      <IconButton
        v-if="stored"
        class="delete"
        :label="texts.delete.button"
        :tooltip="texts.delete.tooltip"
        @click="ask"
      >
        <AppIcon name="delete" />
      </IconButton>
      <div class="answers">
        <AppButton variant="ghost" @click="cancel">{{ texts.cancel }}</AppButton>
        <AppButton variant="primary" type="submit">{{ texts.save }}</AppButton>
      </div>
    </div>

    <ConfirmDialog
      v-if="stored && isAsking"
      :title="texts.delete.question(stored.title)"
      :message="texts.delete.consequence(dogEarCount)"
      :confirm-label="texts.delete.confirm"
      :cancel-label="texts.delete.keep"
      @confirm="remove"
      @cancel="isAsking = false"
    />
  </form>
</template>

<style scoped>
.book-form {
  display: grid;
  gap: var(--space-14);
}

.two {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: var(--space-12);
}

.dates {
  display: grid;
  gap: var(--space-14);
}

.year {
  margin: var(--space-4) 0 0;
  color: var(--muted);
  font: var(--text-small);
}

.look {
  display: grid;
  grid-template-columns: 96px minmax(0, 1fr);
  align-items: center;
  gap: var(--space-18);
}

.options {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-10);
}

.switch {
  justify-self: start;
  min-height: 44px;
  margin-top: calc(-1 * var(--space-8));
  padding: 0;
  border: 0;
  background: none;
  color: var(--muted);
  font-size: 15px;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.switch:hover {
  color: var(--hover);
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-10);
  margin-top: var(--space-6);
}

.delete {
  margin-left: calc(-1 * var(--space-10));
}

.answers {
  display: flex;
  gap: var(--space-10);
  margin-left: auto;
}
</style>
