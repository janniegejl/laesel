<script setup lang="ts">
import { computed, nextTick, onMounted, ref, shallowRef, useId, useTemplateRef, watch } from 'vue'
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
  idsIn,
  writeCompanion,
  missingDetails,
  type Detail,
} from '../../logic/bookForm'
import { coverLook } from '../../logic/covers'
import { isOnlyYear, type DateField } from '../../logic/dates'
import type { StoredBook } from '../../logic/types'
import { companionsOf } from '../../logic/companions'
import { bookForm as texts, genreNames } from '../../texts/bookForm'
import { bookshelf } from '../../texts/bookshelf'
import { useSuggestions } from '../../composables/useSuggestions'
import { formatDate } from '../../logic/dates'
import { booksFor, bookWithTitle, detailsOf, spelledOnShelf, suggestionsFor } from '../../logic/suggestions'
import AppButton from '../atoms/AppButton.vue'
import AppIcon from '../atoms/AppIcon.vue'
import IconButton from '../atoms/IconButton.vue'
import SelectField from '../atoms/SelectField.vue'
import TextField from '../atoms/TextField.vue'
import BookCover from '../molecules/BookCover.vue'
import PhotoPicker from '../molecules/PhotoPicker.vue'
import ColorPicker from '../molecules/ColorPicker.vue'
import ConfirmDialog from '../molecules/ConfirmDialog.vue'
import PaperList from '../molecules/PaperList.vue'
import MotifPicker from '../molecules/MotifPicker.vue'
import FormSection from '../molecules/FormSection.vue'
import AskDetails from '../molecules/AskDetails.vue'
import ToggleSwitch from '../atoms/ToggleSwitch.vue'
import IconChoice from '../molecules/IconChoice.vue'
import RatingRow from '../molecules/RatingRow.vue'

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
  /** The books on the shelf, for suggestions and for seeing that a book is there already. */
  books?: readonly StoredBook[]
  /** Start in the field of the summary, when she came to write it. */
  startsAtSummary?: boolean
  /** Make it read at once, when she came to say that she is done with it. */
  startsFinished?: boolean
}>()
const emit = defineEmits<{
  /** Only the fields that are different from the stored book. One she has emptied is undefined. */
  save: [changes: Partial<StoredBook>, chosenCompanions: string[]]
  /** She has said yes to deleting the book. */
  remove: []
  /** The book she is adding is on the shelf, and she would rather go on with that one. */
  useExisting: [id: string, how: 'readAgain' | 'show' | 'begin']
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

/** How it is read, kept as the two things that paper is not. */
const format = computed({
  get: () => {
    if (values.value.isAudiobook) return 'audio'
    return values.value.isEbook ? 'ebook' : 'paper'
  },
  set: (one) => {
    values.value.isAudiobook = one === 'audio'
    values.value.isEbook = one === 'ebook'
  },
})
const formats = [
  { value: 'paper', label: texts.format.paper, icon: 'paper' },
  { value: 'ebook', label: texts.format.ebook, icon: 'ebook' },
  { value: 'audio', label: texts.audiobook, icon: 'audiobook' },
] as const
const source = computed({
  get: () => {
    const { isOwnBook, isLibraryBook, isBorrowed } = values.value
    // First the one that an older version of the app can write, so the newest answer wins after a rollback.
    if (isLibraryBook) return 'library'
    if (isOwnBook) return 'own'
    return isBorrowed ? 'borrowed' : ''
  },
  set: (one) => {
    values.value.isOwnBook = one === 'own'
    values.value.isLibraryBook = one === 'library'
    values.value.isBorrowed = one === 'borrowed'
  },
})
const sources = [
  { value: 'own', label: texts.source.own, icon: 'ownShelf' },
  { value: 'library', label: texts.library, icon: 'library' },
  { value: 'borrowed', label: texts.source.borrowed, icon: 'borrowed' },
] as const

const save = () => emit('save', changesToSave(current.value, stored.value), idsIn(values.value.companionsAdded))

/** When a book becomes read she is asked once for what its cover and the figures are made from. */
const isNewlyRead = () => values.value.status === 'read' && stored.value?.status !== 'read'
const isAskingMore = ref(false)
/** What was missing when she said that she would fill it in. Marked until the form is closed. */
const wanted = ref(new Set<Detail>())
const mark = (field: Detail) => ({ wanted: wanted.value.has(field) })
async function fillMore() {
  wanted.value = new Set(missingDetails(values.value))
  isAskingMore.value = false
  // Until the parts have let go of each other, opening one would close the one before.
  await nextTick()
  for (const part of form.value?.querySelectorAll('details') ?? []) part.setAttribute('open', '')
  await nextTick()
  form.value?.querySelector('.wanted')?.scrollIntoView({ block: 'center' })
}
/** She will not fill in more, but what is there is still looked at. */
function skipMore() {
  isAskingMore.value = false
  void trySave(false)
}

const submit = () => trySave(true)
async function trySave(mayAsk: boolean) {
  lookAtDates()
  const wrong = Object.keys(problems.value) as FormField[]
  if (wrong.length === 0) {
    if (mayAsk && isNewlyRead() && wanted.value.size === 0 && missingDetails(values.value).length > 0)
      isAskingMore.value = true
    else save()
    return
  }
  checked.value = new Set(Object.keys(values.value) as FormField[])
  await nextTick()
  // The first one in the form, which is not always the first one found.
  const first = [...(form.value?.elements ?? [])].find((element) =>
    wrong.includes(element.getAttribute('name') as FormField),
  )
  if (!(first instanceof HTMLElement)) return
  // It may stand in a folded part.
  first.closest('details')?.setAttribute('open', '')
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
onMounted(async () => {
  // After the dialog around has put the keyboard in the first field.
  await nextTick()
  // She came to finish, and the dates are in the first part.
  if (props.startsFinished) form.value?.querySelector('details.core')?.setAttribute('open', '')
  // The dialog looks for its first field, which now lies folded away in the cover's card.
  if (!stored.value) inputOf('title')?.focus()
  if (props.startsAtSummary) {
    const summary = inputOf('summary')
    summary?.closest('details')?.setAttribute('open', '')
    summary?.focus()
  }
  // She has pressed that she is done with it.
  if (props.startsFinished) {
    choose('read')
    isAskingMore.value = missingDetails(values.value).length > 0
  }
})
const onShelf = () => props.books ?? []
const toItems = (field: 'author' | 'country') =>
  suggestionsFor(onShelf(), field, values.value[field]).map(({ value, count }) => ({
    value,
    label: value,
    note: texts.help.onShelf(count),
  }))
const authorItems = computed(() => toItems('author'))
const countryItems = computed(() => toItems('country'))
/** Fills in what is known of the author and not written yet. */
function chooseAuthor(author: string) {
  const known = detailsOf(onShelf(), author)
  values.value.author = author
  values.value.country ||= known.country ?? ''
  values.value.authorGender ||= known.authorGender ?? ''
}
const authors = useSuggestions(() => authorItems.value.map(({ value }) => value), chooseAuthor)
const countries = useSuggestions(
  () => countryItems.value.map(({ value }) => value),
  (country) => (values.value.country = country),
)
const spelling = computed(() => (authors.isOpen.value ? null : spelledOnShelf(onShelf(), values.value.author)))

/** The title she has answered "another book" to. */
const otherBook = ref('')
const existing = computed(() => {
  if (stored.value || !current.value.isNew || values.value.title === otherBook.value) return undefined
  return bookWithTitle(onShelf(), values.value.title)
})
const EXISTING = {
  read: { how: 'readAgain', label: texts.help.readAgain },
  reading: { how: 'show', label: texts.help.show },
  want: { how: 'begin', label: texts.help.begin },
} as const

/** The books that go with this one, as they will be when she saves. */
const companions = computed(() => {
  const own = stored.value?.id
  const linked = own ? (companionsOf(onShelf()).get(own) ?? []) : []
  const ids = new Set([...linked.map(({ id }) => id), ...idsIn(values.value.companionsAdded)])
  for (const id of idsIn(values.value.companionsRemoved)) ids.delete(id)
  return onShelf().filter(({ id }) => id !== own && ids.has(id))
})
const companionSearch = ref('')
const companionItems = computed(() => {
  const taken = new Set([stored.value?.id, ...companions.value.map(({ id }) => id)])
  return booksFor(onShelf(), companionSearch.value)
    .filter(({ id }) => !taken.has(id))
    .map(({ id, title, author }) => ({ value: id, label: title, ...(author && { note: author }) }))
})
const companionList = useSuggestions(
  () => companionItems.value.map(({ value }) => value),
  (id) => {
    current.value = writeCompanion(current.value, id, true)
    companionSearch.value = ''
  },
)
const removeCompanion = (id: string) => (current.value = writeCompanion(current.value, id, false))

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
  coverPhoto: values.value.coverPhoto,
  motif: values.value.motif,
  rating: values.value.rating,
  isAudiobook: values.value.isAudiobook,
  isFavorite: values.value.isFavorite,
}))
const look = computed(() => coverLook(preview.value))

/** Each part is a card, which says what is in it. One is open at a time, unless she is shown what is missing. */
const cardOf = (says: () => string) => ({
  folded: true,
  card: true,
  says: says(),
  ...(wanted.value.size === 0 && { group: 'book-part' }),
})
const joined = (parts: readonly string[]) => parts.filter(Boolean).join(' · ')
const coreSays = () => {
  const { status, pages, currentPage, finished } = values.value
  const isOnPage = status === 'reading' && pages !== '' && currentPage !== ''
  return joined([
    bookshelf.status[status],
    isOnPage ? texts.says.page(currentPage, pages) : '',
    status === 'read' && finished ? formatDate(finished) : '',
  ])
}
const aboutSays = () => {
  const genre = genres.value.find(({ value }) => value === values.value.genre && value !== '')?.label ?? ''
  const from = sources.find(({ value }) => value === source.value)?.label ?? ''
  const how = formats.find(({ value }) => value === format.value)?.label ?? ''
  return joined([genre, how, from]) || texts.says.nothing
}
const reviewSays = () => {
  const { rating, isFavorite, review } = values.value
  return joined(['★'.repeat(rating), isFavorite ? '♥' : '']) || review || texts.says.notWritten
}
</script>

<!-- Give it an id, and a button elsewhere with type="submit" and that id as its form can save it. -->
<template>
  <form ref="form" class="book-form" novalidate @submit.prevent="submit">
    <header v-if="stored" class="which">
      <h3>{{ stored.title }}</h3>
      <p v-if="stored.author">{{ stored.author }}</p>
    </header>
    <p v-if="wanted.size > 0" class="notice" role="status">{{ texts.wanted }}</p>
    <FormSection
      :title="texts.parts.cover"
      v-bind="cardOf(() => (values.coverPhoto ? texts.says.photo : texts.says.drawn))"
    >
      <div class="look">
        <div inert aria-hidden="true"><BookCover :book="preview" /></div>
        <div class="choose" :class="mark('coverPhoto')">
          <PhotoPicker v-model="values.coverPhoto" @color="values.color = $event" />
          <ColorPicker v-model="values.color" :label="texts.color" />
        </div>
      </div>
      <MotifPicker
        v-model="values.motif"
        :label="texts.motif"
        :background="look.background"
        :motif-color="look.motifColor"
      />
    </FormSection>

    <!-- A new book has this one open: what is needed to put it on the shelf is in it. -->
    <FormSection class="core" :title="texts.parts.core" :open="stored ? undefined : true" v-bind="cardOf(coreSays)">
      <TextField
        v-model="values.title"
        name="title"
        :label="texts.title"
        :error="errorOf('title')"
        autocomplete="off"
        required
      />
      <div v-if="existing" class="notice" role="status">
        <p>
          {{ texts.help.exists(existing.title, existing.status === 'read' ? formatDate(existing.finished ?? '') : '') }}
        </p>
        <div class="replies">
          <AppButton variant="primary" @click="emit('useExisting', existing.id, EXISTING[existing.status].how)">
            {{ EXISTING[existing.status].label }}
          </AppButton>
          <AppButton variant="ghost" @click="otherBook = values.title">{{ texts.help.other }}</AppButton>
        </div>
      </div>
      <div class="suggest" v-on="authors.events">
        <TextField
          v-model="values.author"
          name="author"
          :label="texts.author"
          :error="errorOf('author')"
          autocomplete="off"
          v-bind="authors.attributes.value"
          @blur="check('author')"
        />
        <PaperList
          v-if="authors.isOpen.value"
          :id="authors.id"
          :label="texts.help.authors"
          :items="authorItems"
          :active="authors.active.value"
          @choose="authors.pick"
        />
      </div>
      <div v-if="spelling" class="notice">
        <p>{{ texts.help.spelling(spelling) }}</p>
        <div class="replies">
          <AppButton variant="ghost" @click="chooseAuthor(spelling)">{{ texts.help.useSpelling }}</AppButton>
        </div>
      </div>
      <fieldset class="places">
        <legend>{{ texts.status }}</legend>
        <label v-for="place in statuses" :key="place.value" :class="{ chosen: values.status === place.value }">
          <input type="radio" name="status" :checked="values.status === place.value" @change="choose(place.value)" />
          <span>{{ place.label }}</span>
        </label>
      </fieldset>

      <!-- What is needed to put it on the shelf stands first, and the rest waits folded. -->
      <div class="first">
        <!-- The app she listens in knows how far she is, so a book she hears has no pages to fill in. -->
        <!-- Not type="number": there the browser gives "312,5" and "abc" as empty, and the number would be deleted. -->
        <div v-if="!values.isAudiobook || errorOf('pages') || errorOf('currentPage')" class="two">
          <TextField
            v-model="values.pages"
            name="pages"
            :class="mark('pages')"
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
              :class="mark('finished')"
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
      </div>
    </FormSection>

    <FormSection :title="texts.parts.about" v-bind="cardOf(aboutSays)">
      <div class="two">
        <div class="suggest" v-on="countries.events">
          <TextField
            v-model="values.country"
            name="country"
            :class="mark('country')"
            :label="texts.country"
            :error="errorOf('country')"
            autocomplete="off"
            v-bind="countries.attributes.value"
            @blur="check('country')"
          />
          <PaperList
            v-if="countries.isOpen.value"
            :id="countries.id"
            :label="texts.help.countries"
            :items="countryItems"
            :active="countries.active.value"
            @choose="countries.pick"
          />
        </div>
        <SelectField
          v-model="values.authorGender"
          :class="mark('authorGender')"
          :label="texts.authorGender"
          :options="genders"
        />
      </div>
      <SelectField v-model="values.genre" :class="mark('genre')" :label="texts.genre" :options="genres" />
      <IconChoice v-model="format" :label="texts.format.label" :options="formats" />
      <IconChoice v-model="source" :label="texts.source.label" :options="sources" />
      <div>
        <ToggleSwitch v-model="values.isBookClub" :label="texts.bookClub">
          <template #icon><AppIcon name="bookClub" /></template>
        </ToggleSwitch>
        <ToggleSwitch v-model="values.readBefore" :label="texts.readBefore">
          <template #icon><AppIcon name="restart" /></template>
        </ToggleSwitch>
      </div>
    </FormSection>

    <FormSection :title="texts.parts.words" v-bind="cardOf(() => values.summary || texts.says.notWritten)">
      <TextField
        v-model="values.summary"
        name="summary"
        :class="['bare', mark('summary')]"
        multiline
        rows="5"
        :label="texts.summary"
        :placeholder="texts.summaryQuestion"
        :error="errorOf('summary')"
        @blur="check('summary')"
      />
    </FormSection>

    <FormSection :title="texts.parts.review" v-bind="cardOf(reviewSays)">
      <!-- A book she only wishes for cannot be rated. What one from before has stays in sight. -->
      <div v-if="values.status !== 'want' || values.isFavorite || values.rating" :class="mark('rating')">
        <RatingRow
          v-model:stars="values.rating"
          v-model:favorite="values.isFavorite"
          :label="texts.rating"
          :favorite-label="texts.favorite"
        />
      </div>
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

      <div v-if="onShelf().length > 0" class="companions">
        <div class="suggest" v-on="companionList.events" @keydown.enter.prevent>
          <TextField
            v-model="companionSearch"
            name="companion"
            :label="texts.companions.label"
            :placeholder="texts.companions.placeholder"
            autocomplete="off"
            v-bind="companionList.attributes.value"
          />
          <PaperList
            v-if="companionList.isOpen.value"
            :id="companionList.id"
            :label="texts.companions.list"
            :items="companionItems"
            :active="companionList.active.value"
            @choose="companionList.pick"
          />
        </div>
        <ul v-if="companions.length > 0" class="chosen" role="list">
          <li v-for="one in companions" :key="one.id">
            <AppButton
              variant="ghost"
              :aria-label="texts.companions.remove(one.title)"
              @click="removeCompanion(one.id)"
            >
              {{ one.title }} <span aria-hidden="true">×</span>
            </AppButton>
          </li>
        </ul>
      </div>
    </FormSection>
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

    <AskDetails v-if="isAskingMore" @fill="fillMore" @skip="skipMore" @close="isAskingMore = false" />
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
/* Only the list of companions: the chosen place has the class "chosen" too, and must keep its size. */
ul.chosen {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-8);
  margin: var(--space-8) 0 0;
  padding: 0;
  list-style: none;
}

.suggest {
  position: relative;
}

.notice {
  padding: var(--space-12) var(--space-16);
  border-radius: var(--radius-card);
  background: var(--selected-surface);
}

.notice p {
  margin: 0 0 var(--space-8);
}

.replies {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-8);
}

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

/* Two dates share a telephone's width, also inside a card, and the whole year must be seen. */
.dates :deep(input[type='date']) {
  padding-inline: var(--space-6);
}

.year {
  margin: var(--space-4) 0 0;
  color: var(--muted);
  font: var(--text-small);
}

.look {
  display: grid;
  grid-template-columns: 96px minmax(0, 1fr);
  align-items: start;
  gap: var(--space-18);
}

.places {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--space-8);
  margin: 0;
  padding: 0;
  border: 0;
}

.places legend {
  margin-bottom: var(--space-8);
  padding: 0;
  font: var(--text-label);
}

.places label {
  position: relative;
  display: grid;
  place-items: center;
  min-height: 48px;
  border: 1.5px solid var(--line);
  border-radius: var(--radius-field);
  background: var(--card);
  font: var(--text-option);
  cursor: pointer;
}

.places .chosen {
  border-color: light-dark(var(--selected), var(--hover));
  background: var(--selected-surface);
}

.places label:has(:focus-visible) {
  outline: 3px solid var(--hover);
  outline-offset: 2px;
}

/* The real button lies invisibly on top. */
.places input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  opacity: 0;
  cursor: inherit;
}

.choose {
  display: grid;
  gap: var(--space-12);
}

.wanted :deep(input),
.wanted :deep(select),
.wanted :deep(textarea),
.choose.wanted :deep(label) {
  border-color: var(--accent);
}

.which h3 {
  margin: 0;
  font: 600 22px var(--font-title);
  overflow-wrap: anywhere;
}

.which p {
  margin: 0;
  color: var(--muted);
}

.first {
  display: grid;
  gap: var(--space-14);
}

/* Two beside each other also on a telephone, so all that is needed is on the first screen. */
.two {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

/* The name over the part says it already, so the field's own is only read aloud. */
.bare :deep(label) {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.rating-row.wanted,
.wanted > .rating-row {
  border-radius: var(--radius-field);
  outline: 2px solid var(--accent);
  outline-offset: 4px;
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
