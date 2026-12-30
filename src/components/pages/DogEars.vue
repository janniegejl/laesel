<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { useBackCloses } from '../../composables/useBackCloses'
import { useCloseWarning } from '../../composables/useCloseWarning'
import { useKeptDrafts } from '../../composables/useKeptDrafts'
import { SECONDS_AFTER_DELETING, useToast } from '../../composables/useToast'
import { useAuth } from '../../data/auth'
import { useLibrary } from '../../data/library'
import { draftOf, EMPTY_DRAFT, toDogEar, type DogEarDraft } from '../../logic/dogEars'
import { createId } from '../../logic/ids'
import type { DogEar } from '../../logic/types'
import { dogEars as texts } from '../../texts/dogEars'
import { errorText } from '../../texts/errorText'
import AppButton from '../atoms/AppButton.vue'
import AppIcon from '../atoms/AppIcon.vue'
import ConfirmDialog from '../molecules/ConfirmDialog.vue'
import DogEarCard from '../molecules/DogEarCard.vue'
import EmptyState from '../molecules/EmptyState.vue'
import AppDialog from '../organisms/AppDialog.vue'
import DogEarForm from '../organisms/DogEarForm.vue'
import PageLayout from '../templates/PageLayout.vue'

const { user } = useAuth()
const uid = user.value?.uid ?? ''
const { books, dogEars, loaded, saveDogEar, deleteDogEar, refusedDogEars, forgetRefusedDogEar } = useLibrary()
const { keepDogEar, keptDogEar, dropDogEar } = useKeptDrafts()
const toast = useToast()

const titles = computed(() => new Map(books.value.map(({ id, title }) => [id, title])))
/** Those she is reading first, then by title. */
const choices = computed(() =>
  books.value.toSorted(
    (a, b) => Number(b.status === 'reading') - Number(a.status === 'reading') || a.title.localeCompare(b.title, 'da'),
  ),
)

/** Mixed within each group, and the same as long as she is on the page. */
const salt = createId()
/** A number that looks drawn by lot, from the letters of the id. */
function mix(id: string): number {
  let sum = 0
  for (let at = 0; at < id.length + salt.length; at += 1) {
    sum = (sum * 31 + (`${salt}${id}`.codePointAt(at) ?? 0)) % 1_000_003
  }
  return sum
}
/** The one she has just folded stands first. */
const newId = ref('')
const GROUPS = ['quote', 'note', 'character'] as const
const groups = computed(() =>
  GROUPS.map((kind) => ({
    kind,
    items: dogEars.value
      .filter((dogEar) => dogEar.kind === kind && titles.value.has(dogEar.bookId))
      .toSorted((a, b) => Number(b.id === newId.value) - Number(a.id === newId.value) || mix(a.id) - mix(b.id)),
  })).filter(({ items }) => items.length > 0),
)
const isEmpty = computed(() => groups.value.length === 0)

/** The dog-ear that is open. Without `saved` it is a new one. A refused one was never taken by the server. */
const open = shallowRef<{ saved?: DogEar; isRefused?: boolean }>()
const draft = ref<DogEarDraft>({ ...EMPTY_DRAFT })
const isSaved = ref(false)
const isDirty = () => {
  const before = open.value?.saved ? draftOf(open.value.saved) : EMPTY_DRAFT
  return JSON.stringify(draft.value) !== JSON.stringify(before)
}

function fold() {
  isSaved.value = false
  open.value = {}
  draft.value = { ...(keptDogEar(uid, '') ?? EMPTY_DRAFT) }
}
function edit(saved: DogEar) {
  isSaved.value = false
  open.value = { saved }
  draft.value = { ...(keptDogEar(uid, saved.id) ?? draftOf(saved)) }
}
/** What she has not saved stays for as long as the tab is open. */
function keepText() {
  if (!open.value || open.value.isRefused || isSaved.value) return
  const id = open.value.saved?.id ?? ''
  if (isDirty()) keepDogEar(uid, id, draft.value)
  else dropDogEar(uid, id)
}
/** The refused text that she is asked about, before it is thrown away. */
const toForget = ref('')
function close() {
  if (open.value?.isRefused && !isSaved.value) toForget.value = open.value.saved?.id ?? ''
  keepText()
  open.value = undefined
  isSaved.value = false
}
function forget() {
  forgetRefusedDogEar(toForget.value)
  toForget.value = ''
}
useBackCloses(() => open.value !== undefined, close)
useCloseWarning(() => open.value !== undefined && isDirty())

const HIGHLIGHT_MS = 6000
/** Long enough to see the corner roll up. */
const CLOSE_MS = 750
let closing = 0
let fading = 0
onBeforeUnmount(() => {
  keepText()
  clearTimeout(closing)
  clearTimeout(fading)
})

async function save() {
  const current = open.value
  if (!current || isSaved.value) return
  const { saved } = current
  // What the form does not show stays, and what she emptied does not.
  const inForm = new Set(['text', 'characterName', 'page'])
  const others = Object.fromEntries(Object.entries(saved ?? {}).filter(([name]) => !inForm.has(name)))
  const written = toDogEar(draft.value, saved?.id ?? createId(), saved?.addedAt ?? Date.now())
  const dogEar: DogEar = { ...others, ...written }
  try {
    await saveDogEar(dogEar, current.isRefused ? undefined : saved)
  } catch (problem) {
    toast.show(errorText(problem))
    return
  }
  dropDogEar(uid, saved?.id ?? '')
  isSaved.value = true
  closing = window.setTimeout(() => {
    // She can have gone back and opened another one in the meantime.
    if (open.value === current) close()
    toast.show(saved ? texts.updated : texts.saved)
    if (saved) return
    newId.value = dogEar.id
    clearTimeout(fading)
    fading = window.setTimeout(() => (newId.value = ''), HIGHLIGHT_MS)
  }, CLOSE_MS)
}

/** What the server refused is opened again, so nothing she wrote is lost. Each one once while she is on the page. */
const offered = new Set<DogEar>()
watch(
  () => [open.value === undefined && toForget.value === '', refusedDogEars.value] as const,
  ([isFree, list]) => {
    const refused = list.find((one) => !offered.has(one))
    if (!isFree || !refused) return
    offered.add(refused)
    open.value = { saved: refused, isRefused: true }
    draft.value = draftOf(refused)
  },
  { immediate: true },
)

const toRemove = shallowRef<DogEar>()
async function remove() {
  const gone = toRemove.value
  toRemove.value = undefined
  if (!gone) return
  try {
    await deleteDogEar(gone.id)
    dropDogEar(uid, gone.id)
    toast.show(texts.deleted, {
      seconds: SECONDS_AFTER_DELETING,
      undo: () => void saveDogEar(gone).catch((problem: unknown) => toast.show(errorText(problem))),
    })
  } catch (problem) {
    toast.show(errorText(problem))
  }
}

async function toggleFavorite(dogEar: DogEar) {
  try {
    await saveDogEar({ ...dogEar, isFavorite: !dogEar.isFavorite }, dogEar)
  } catch (problem) {
    toast.show(errorText(problem))
  }
}
</script>

<template>
  <PageLayout :title="texts.title" :has-dialog="open !== undefined">
    <div class="dog-ears">
      <template v-if="loaded">
        <EmptyState v-if="books.length === 0" :title="texts.empty.title" :message="texts.empty.noBooks" />
        <template v-else>
          <div class="bar">
            <AppButton variant="primary" @click="fold">{{ texts.fold }}</AppButton>
          </div>
          <EmptyState v-if="isEmpty" :title="texts.empty.title" :message="texts.empty.message" />
        </template>
        <component
          :is="group.kind === 'quote' ? 'section' : 'details'"
          v-for="group in groups"
          :key="group.kind"
          class="group"
          :open="group.kind !== 'quote' && group.items.some(({ id }) => id === newId) ? true : undefined"
        >
          <component :is="group.kind === 'quote' ? 'div' : 'summary'" class="heading">
            <h3>
              {{ texts.groups[group.kind] }} <small>{{ group.items.length }}</small>
            </h3>
            <AppIcon v-if="group.kind !== 'quote'" class="chevron" name="chevronDown" :size="22" />
          </component>
          <ul>
            <li v-for="dogEar in group.items" :key="dogEar.id">
              <DogEarCard
                :dog-ear="dogEar"
                :title="titles.get(dogEar.bookId) ?? ''"
                :is-new="dogEar.id === newId"
                @edit="edit(dogEar)"
                @remove="toRemove = dogEar"
                @toggle-favorite="toggleFavorite(dogEar)"
              />
            </li>
          </ul>
        </component>
      </template>
    </div>

    <AppDialog v-if="open" :title="open.saved ? texts.form.edit : texts.form.add" @close="close">
      <DogEarForm
        v-model="draft"
        :books="choices"
        :saved="dogEars"
        :saved-kind="open.saved?.kind"
        :is-saved="isSaved"
        @save="save"
      />
    </AppDialog>
    <ConfirmDialog
      v-if="toRemove"
      :title="texts.confirm.title"
      :message="texts.confirm.message"
      :cancel-label="texts.confirm.keep"
      :confirm-label="texts.confirm.delete"
      prominent="cancel"
      @cancel="toRemove = undefined"
      @confirm="remove"
    />
    <ConfirmDialog
      v-if="toForget"
      :title="texts.refused.title"
      :message="texts.refused.message"
      :cancel-label="texts.confirm.keep"
      :confirm-label="texts.confirm.delete"
      prominent="cancel"
      @cancel="toForget = ''"
      @confirm="forget"
    />
  </PageLayout>
</template>

<style scoped>
.bar {
  display: flex;
  justify-content: flex-end;
  margin-bottom: var(--space-24);
}

.group {
  margin-bottom: var(--space-24);
}

details.group {
  border-top: 1.5px solid var(--line);
}

summary {
  display: flex;
  align-items: center;
  min-height: 64px;
  cursor: pointer;
}

h3 {
  margin: 0 0 var(--space-12);
  font: var(--text-panel-title);
}

summary h3 {
  margin: 0;
}

.chevron {
  margin-left: auto;
  fill: none;
  stroke: currentcolor;
  transition: transform 0.2s;
}

details[open] .chevron {
  transform: rotate(180deg);
}

h3 small {
  color: var(--muted);
  font: var(--text-small);
}

ul {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 270px), 1fr));
  gap: var(--space-12);
  margin: 0;
  padding: 0;
  list-style: none;
}
</style>
