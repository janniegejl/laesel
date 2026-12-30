<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import { useAccountDeletion } from '../../composables/useAccountDeletion'
import { useCopyIn } from '../../composables/useCopyIn'
import { useCopyOut } from '../../composables/useCopyOut'
import { useKeptDrafts } from '../../composables/useKeptDrafts'
import { useToast } from '../../composables/useToast'
import { signInMethods } from '../../data/account'
import { useAuth } from '../../data/auth'
import { running } from '../../data/running'
import { formatDate, toDateText } from '../../logic/dates'
import { HOME } from '../../logic/signInPath'
import { account as texts } from '../../texts/account'
import { copy } from '../../texts/copy'
import AppButton from '../atoms/AppButton.vue'
import AppIcon from '../atoms/AppIcon.vue'
import PageNotice from '../molecules/PageNotice.vue'
import SaveCopy from '../molecules/SaveCopy.vue'
import CopyReport from '../organisms/CopyReport.vue'
import DeleteAccount from '../organisms/DeleteAccount.vue'
import PageLayout from '../templates/PageLayout.vue'

// App.vue makes a new page for each user, so this one belongs to one user from beginning to end.
const { user } = useAuth()
const uid = user.value?.uid ?? ''
const router = useRouter()
const { clear } = useToast()
const { dropAllOf, secure, release } = useKeptDrafts()

/** Long enough for the browser to have taken the file, also a large one. */
const MS_BEFORE_FORGOTTEN = 60_000
function download(filename: string, html: string) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }))
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), MS_BEFORE_FORGOTTEN)
}
const { save, isSaving, outcome, savedOn, forget } = useCopyOut({ uid, download, today: () => toDateText(new Date()) })
/** There are two buttons for it, and the answer belongs at the one she used. */
const savedFrom = ref<'copy' | 'deletion'>('copy')
function saveFrom(place: 'copy' | 'deletion') {
  savedFrom.value = place
  void save()
}

/** Text that was offered in the message is not lost with it: the form on Min bogreol opens with it. */
function clearMessage() {
  secure()
  clear()
  release()
}
const { state, choose, confirm, close, halfIn, accept, forget: forgetHalf } = useCopyIn({ uid, clearMessage })
const picker = useTemplateRef('picker')
function readChosen() {
  const { value: input } = picker
  const file = input?.files?.[0]
  if (file) void choose(file)
  // Otherwise nothing happens when she chooses the same file again.
  if (input) input.value = ''
}

const { remove, error, stillInterrupted } = useAccountDeletion({
  uid,
  onEnded: ({ isCertain, wasAlone }) => {
    if (isCertain) {
      forget()
      forgetHalf()
    }
    dropAllOf(uid)
    // Without the address of this page, which the next one to sign in has not asked for.
    if (wasAlone) void router.replace(HOME)
  },
})

const waiting = computed(() => {
  if (isSaving.value) return texts.copy.saving
  if (state.value.step === 'reading') return texts.copy.reading
  if (state.value.step !== 'importing') return ''
  const { done, total } = state.value
  return `${total > 0 ? copy.progress(done, total) : texts.copy.reading} ${texts.copy.stay}`
})
/** These change what is stored, so she stays until they are over. */
const isChanging = computed(() => running.value === 'deletion' || state.value.step === 'importing')
// She is always let go when she is signed out in another tab.
onBeforeRouteLeave(() => !isChanging.value || user.value?.uid !== uid)

const report = useTemplateRef('report')
const loadButton = useTemplateRef('loadButton')
const focusLoad = () => loadButton.value?.querySelector('button')?.focus()
async function letBe(day: string) {
  accept(day)
  await nextTick()
  // The button is gone.
  focusLoad()
}
watch(
  () => state.value.step,
  async (step) => {
    await nextTick()
    if (step === 'plan' || step === 'done') report.value?.focus()
    if (step === 'idle') focusLoad()
  },
)
</script>

<template>
  <PageLayout :title="texts.title" :waiting="waiting">
    <div class="account-settings">
      <section class="copies">
        <h3>{{ texts.copy.title }}</h3>
        <p>{{ texts.copy.help }}</p>
        <p class="day">{{ savedOn ? texts.copy.savedOn(formatDate(savedOn)) : texts.copy.notSavedYet }}</p>
        <div class="choices">
          <SaveCopy :outcome="savedFrom === 'copy' ? outcome : null" @save="saveFrom('copy')" />
          <div ref="loadButton">
            <AppButton variant="ghost" @click="picker?.click()">
              <AppIcon name="upload" />{{ texts.copy.load }}
            </AppButton>
          </div>
          <input
            ref="picker"
            type="file"
            accept=".html,.json,text/html,application/json"
            :aria-label="texts.copy.choose"
            hidden
            @change="readChosen"
          />
        </div>
        <div role="alert">
          <p v-if="state.step === 'idle' && state.error" class="error">{{ state.error }}</p>
        </div>
        <div class="half-in" role="status">
          <template v-if="state.step !== 'importing'">
            <PageNotice v-for="day in halfIn" :key="day" :message="texts.copy.halfIn(day && formatDate(day))">
              <AppButton variant="ghost" @click="letBe(day)">{{ texts.copy.letBe }}</AppButton>
            </PageNotice>
          </template>
        </div>
        <CopyReport v-if="state.step === 'plan'" ref="report" :plan="state.plan" @confirm="confirm" @close="close" />
        <CopyReport
          v-else-if="state.step === 'done'"
          ref="report"
          :plan="state.plan"
          :result="state.result"
          @close="close"
        />
      </section>

      <section>
        <h3>{{ texts.deletion.title }}</h3>
        <p>{{ texts.deletion.help }}</p>
        <DeleteAccount :methods="signInMethods()" :error="error" :still-interrupted="stillInterrupted" @remove="remove">
          <SaveCopy :outcome="savedFrom === 'deletion' ? outcome : null" @save="saveFrom('deletion')" />
        </DeleteAccount>
      </section>
    </div>
  </PageLayout>
</template>

<style scoped>
.account-settings {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-48);
  max-width: 720px;
}

section {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-14);
}

.copies {
  padding: clamp(18px, 4vw, 30px);
  border-radius: var(--radius-surface);
  background: var(--surface-pink);
}

h3 {
  font: var(--text-dialog-title);
}

p {
  margin: 0;
}

.day {
  color: var(--muted);
  font: var(--text-small);
}

.choices {
  /* The usual line around a button cannot be seen on this surface. */
  --line: var(--muted);

  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: var(--space-10);
}

.half-in {
  display: grid;
  gap: var(--space-10);
}

.error {
  color: var(--error);
}
</style>
