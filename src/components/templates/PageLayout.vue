<script setup lang="ts">
import { useChosenYear } from '../../composables/useChosenYear'
import { useShelfRainbow, useSortOrder } from '../../composables/useSortOrder'
import { toDateText } from '../../logic/dates'
import { leadOf, shelfView, START } from '../../logic/shelfView'
import { genreNames } from '../../texts/bookForm'
import { computed, nextTick, onMounted, ref, useTemplateRef, watch, watchEffect } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useAccountEnding } from '../../composables/useAccountDeletion'
import { useDelayed } from '../../composables/useDelayed'
import { useKeptDrafts } from '../../composables/useKeptDrafts'
import { useRefusedChanges } from '../../composables/useRefusedChanges'
import { useRoomBelow } from '../../composables/useRoomBelow'
import { useSafeExit } from '../../composables/useSafeExit'
import { useToast } from '../../composables/useToast'
import { useAuth } from '../../data/auth'
import { appVersion, environment, isFeatureOn } from '../../data/environment'
import { interruptedDeletionOf } from '../../data/interruptedDeletions'
import { useLibrary, type RefusedChange } from '../../data/library'
import { ACCOUNT, BOOKKEEPING, DOG_EARS, HOME, SIDESPRING } from '../../logic/signInPath'
import { account } from '../../texts/account'
import { auth } from '../../texts/auth'
import { bookshelf } from '../../texts/bookshelf'
import { bookkeeping as bookkeepingTexts } from '../../texts/bookkeeping'
import { dogEars as dogEarTexts } from '../../texts/dogEars'
import { errors } from '../../texts/errors'
import { errorText } from '../../texts/errorText'
import { layout as texts } from '../../texts/layout'
import { noticesOf } from '../../texts/notices'
import { refused as refusedTexts } from '../../texts/refused'
import { sidespring as sidespringTexts } from '../../texts/sidespring'
import AppButton from '../atoms/AppButton.vue'
import PageTitle from '../atoms/PageTitle.vue'
import AppToast from '../molecules/AppToast.vue'
import ConfirmDialog from '../molecules/ConfirmDialog.vue'
import PageNotice from '../molecules/PageNotice.vue'
import SpineShelf from '../organisms/SpineShelf.vue'
import TopMenu from '../organisms/TopMenu.vue'
import YearStacks from '../organisms/YearStacks.vue'

// Around every page, also the one for signing in: the top, what she has to be told, and signing out at the bottom.
const props = defineProps<{
  title: string
  /** The title is only read aloud, where the page explains itself. */
  isTitleHidden?: boolean
  /** The line under the name. */
  lead?: string
  /** A dialog is open and shows the message itself. */
  hasDialog?: boolean
  /** What is waited for. Nothing on the page can be used meanwhile. */
  waiting?: string
  /** The shelf with the read books stands at the top. A page that fills the slot "shelf" has its own. */
  hasShelf?: boolean
  /** No top at all, for a page that carries the name itself. */
  isPlain?: boolean
}>()
/** She has followed a link to the page that is open already, so it starts afresh. */
const emit = defineEmits<{ restart: [] }>()

/** Only the pages that exist. A new one gets its line here. */
const PAGES = [
  { label: bookshelf.menu.bookshelf, to: HOME },
  ...(isFeatureOn('bookkeeping') ? [{ label: bookkeepingTexts.title, to: BOOKKEEPING }] : []),
  ...(isFeatureOn('dogEars') ? [{ label: dogEarTexts.title, to: DOG_EARS }] : []),
  ...(isFeatureOn('sidespring') ? [{ label: sidespringTexts.title, to: SIDESPRING }] : []),
]
const MS_BEFORE_NOT_SAVED = 2000

const route = useRoute()
const router = useRouter()
const { user } = useAuth()
const { books, error, hasUnsavedChanges, refusedChanges, hasRefusedChanges } = useLibrary()
const { drafts, hasText, keep, secure } = useKeptDrafts()
const refused = useRefusedChanges({ keep })
const { notices: refusedNotices } = refused
const toast = useToast()
const exit = useSafeExit({
  clearMessage: () => {
    // Until it is known whether she leaves. App.vue takes care of it then.
    secure()
    toast.clear()
  },
  hasDraft: () => hasText.value || hasRefusedChanges.value,
})
const { isWaiting, question } = exit
const { ending, runningText } = useAccountEnding()

const chosenYear = useChosenYear()
const order = useSortOrder()
const isRainbow = useShelfRainbow()
/** The same as on Min bogreol, without its filter and search. */
const shelf = computed(() => {
  if (!props.hasShelf || books.value.length === 0) return
  const today = toDateText(new Date())
  const view = shelfView(books.value, { ...START, year: chosenYear.value }, { order: order.value, today, genreNames })
  return { ...view, lead: bookshelf.leadOf(leadOf(books.value, view.year, today)) }
})
function openBook(id: string) {
  void router.push({ path: HOME, query: { view: id } })
}
function openYear(year: number) {
  chosenYear.value = year
  void router.push(HOME)
}

const isNotSaved = useDelayed(() => hasUnsavedChanges.value, MS_BEFORE_NOT_SAVED)
const titleOf = (id: string) => books.value.find((book) => book.id === id)?.title
const notices = computed(() =>
  noticesOf(
    error.value,
    titleOf,
    refusedChanges.value.map(({ bookId }) => bookId),
  ),
)
/** Her own are opened by Min bogreol as soon as it can. */
const hasOtherDraft = computed(
  () =>
    (hasRefusedChanges.value && refusedChanges.value.length === 0) ||
    drafts.value.some(({ uid }) => uid !== user.value?.uid),
)
/** Something here is not saved by being online again, only by the one who wrote it. */
const isKeeping = computed(
  () => hasText.value || hasRefusedChanges.value || notices.value.some(({ kind }) => kind === 'unsent'),
)

watchEffect(() => {
  document.title = texts.tabTitle(props.title)
})

const pageTitle = useTemplateRef('pageTitle')
const focusTitle = () => (pageTitle.value?.$el as HTMLElement | undefined)?.focus({ preventScroll: true })
function closeEnding() {
  ending.value = null
  // The button is gone, so the keyboard goes on from here.
  focusTitle()
}
/** App.vue makes a new page for each user. */
const { isInterrupted, forget } = interruptedDeletionOf(user.value?.uid ?? '')
/** On the page for the account it stands where she can try again. */
const showsInterrupted = computed(
  () => user.value && isInterrupted.value && !runningText.value && route.path !== ACCOUNT,
)
function keepAccount() {
  forget()
  focusTitle()
}
/** Min bogreol opens the form with it. */
function openRefused(change: RefusedChange) {
  refused.take(change)
  if (route.path !== HOME) void router.push(HOME)
}
function letGoRefused(change: RefusedChange) {
  refused.letGo(change)
  focusTitle()
}
/** Another page gives the keyboard to its own title, in App.vue. */
function followLink(to: string) {
  if (to !== route.path) return
  focusTitle()
  const isStill = matchMedia('(prefers-reduced-motion: reduce)').matches
  scrollTo({ top: 0, behavior: isStill ? 'auto' : 'smooth' })
  emit('restart')
}
const content = useTemplateRef('content')

/** Nothing can be changed on any page while the account is being deleted. */
const waitingFor = computed(() => runningText.value || props.waiting)

/** The browser takes the keyboard from a page that cannot be used, and does not give it back. */
let hadFocus: Element | null = null
watch(
  () => Boolean(waitingFor.value),
  async (isLocked) => {
    if (isLocked) hadFocus = document.activeElement
    else {
      await nextTick()
      if (document.activeElement !== document.body) return
      // This page can also have come while it was locked, and then its title could not have the keyboard.
      if (hadFocus instanceof HTMLElement && hadFocus.isConnected) hadFocus.focus()
      else focusTitle()
    }
  },
)

/** Read aloud in the dialog that is closed now, so not again here. */
const toldId = ref(0)
watch(
  () => props.hasDialog,
  () => {
    toldId.value = toast.lastTold()
  },
)
watch(
  toast.messageId,
  () => {
    if (!props.hasDialog) toast.markTold()
  },
  // When it is known whether the dialog is still open.
  { flush: 'post', immediate: true },
)
const isTold = computed(() => toast.messageId.value === toldId.value)
/** Empty while the open dialog shows it. */
const message = computed(() => (props.hasDialog ? '' : toast.message.value))
const shownToast = computed(() => ({
  messageId: toast.messageId.value,
  canUndo: toast.canUndo.value,
  onUndo: toast.undo,
  onHold: toast.hold,
}))
const layout = useTemplateRef('layout')
const room = useRoomBelow(
  () => layout.value?.querySelector('.app-toast .box'),
  [toast.messageId, () => props.hasDialog],
)
/** A screen reader only reads what comes in a place it already knows. */
const isReady = ref(false)
onMounted(async () => {
  await nextTick()
  isReady.value = true
})

const footer = useTemplateRef('footer')
const tell = (problem: unknown) => toast.show(errorText(problem))
async function stay() {
  exit.stay()
  await nextTick()
  // The page could not be used while it waited, so the button has lost the keyboard.
  if (document.activeElement === document.body) footer.value?.querySelector('button')?.focus()
}
</script>

<template>
  <div ref="layout" class="page-layout" :style="{ paddingBottom: room }">
    <!-- Nothing can be changed after she has asked to leave. -->
    <div class="page" :inert="isWaiting || Boolean(waitingFor)">
      <a class="skip" href="#content" @click.prevent="content?.focus()">{{ texts.skipToContent }}</a>
      <p v-if="environment === 'qa'" class="qa">{{ texts.qa(appVersion) }}</p>
      <TopMenu
        v-if="!isPlain"
        :items="user ? PAGES : []"
        :lead="lead ?? shelf?.lead ?? bookshelf.lead.start"
        @navigate="followLink"
      >
        <template v-if="$slots.shelf || shelf" #default>
          <slot name="shelf">
            <div v-if="shelf" class="shelf-row">
              <SpineShelf
                class="spines"
                :books="shelf.spines"
                :year="shelf.year"
                :is-rainbow="isRainbow"
                @open="openBook"
              />
              <YearStacks :stacks="shelf.stacks" :is-rainbow="isRainbow" @choose="openYear" />
            </div>
          </slot>
        </template>
      </TopMenu>

      <main id="content" ref="content" tabindex="-1">
        <!-- On the page all the time, so a screen reader hears when something comes. It lies over the page and moves nothing. -->
        <div class="not-saved" role="status">
          <span v-if="user && isNotSaved">{{ texts.notSaved }}</span>
        </div>
        <div class="notices" role="status">
          <template v-if="isReady">
            <PageNotice v-if="!user && ending" :is-good="ending.isCertain" :message="ending.message">
              <AppButton variant="ghost" @click="closeEnding">{{ account.deletion.closeEnding }}</AppButton>
            </PageNotice>
            <PageNotice v-if="showsInterrupted" :message="errors['deletion-interrupted']">
              <AppButton variant="ghost" @click="keepAccount">{{ account.deletion.keepAfterAll }}</AppButton>
            </PageNotice>
            <PageNotice v-if="hasOtherDraft" :message="texts.draftWaiting" />
            <PageNotice v-for="{ change, text } in refusedNotices" :key="`refused-${change.bookId}`" :message="text">
              <AppButton variant="ghost" @click="openRefused(change)">{{ refusedTexts.open }}</AppButton>
              <AppButton variant="ghost" @click="letGoRefused(change)">{{ refusedTexts.letGo }}</AppButton>
            </PageNotice>
            <PageNotice v-for="{ kind, text } in notices" :key="kind" :message="text">
              <AppButton v-if="kind === 'not-loaded'" variant="ghost" @click="exit.loadAgain().catch(tell)">
                {{ texts.loadAgain }}
              </AppButton>
            </PageNotice>
          </template>
        </div>
        <PageTitle
          id="page-title"
          ref="pageTitle"
          :class="{ 'read-aloud': isTitleHidden }"
          :title="title"
          :level="2"
          tabindex="-1"
        />
        <slot />
      </main>

      <footer v-if="user" ref="footer">
        <span>{{ texts.signedInAs(user.email) }}</span>
        <div class="own">
          <RouterLink :to="ACCOUNT" @click="followLink(ACCOUNT)">{{ account.link }}</RouterLink>
          <AppButton variant="ghost" @click="exit.signOut().catch(tell)">{{ auth.signOut }}</AppButton>
        </div>
      </footer>

      <!-- Two, as a screen reader only reads what comes in a place that was there before, and was empty. -->
      <AppToast v-bind="shownToast" :message="isTold ? '' : message" />
      <AppToast v-if="isTold && message" v-bind="shownToast" is-told :message="message" />
    </div>
    <div class="waiting" role="status">
      <span v-if="isWaiting || waitingFor">{{ waitingFor || texts.waiting }}</span>
    </div>
    <ConfirmDialog
      v-if="question"
      :title="texts.leaving.title"
      :message="(isKeeping ? texts.leaving.keptMessage : texts.leaving.message)[question]"
      :confirm-label="texts.leaving.confirm[question]"
      :cancel-label="texts.leaving.stay"
      prominent="cancel"
      @confirm="exit.leave().catch(tell)"
      @cancel="stay"
    />
  </div>
</template>

<style scoped>
.shelf-row {
  display: flex;
  align-items: flex-end;
  gap: var(--space-24);
}

.spines {
  flex: 1;
  min-width: 0;
}

.page {
  display: flex;
  flex-direction: column;
  min-height: 100dvh;
}

.skip {
  position: absolute;
  z-index: 40;
  top: 0;
  left: max(5vw, var(--space-16));
  padding: var(--space-12) var(--space-18);
  border-radius: 0 0 var(--radius-field) var(--radius-field);
  background: var(--card);
  color: var(--ink);
  transform: translateY(-110%);
}

.skip:focus {
  transform: none;
}

.qa {
  margin: 0;
  padding: var(--space-4) max(5vw, var(--space-16));
  background: var(--highlight-new);
  font: var(--text-label);
}

main,
footer {
  width: 100%;
  max-width: calc(1240px + 2 * max(5vw, 16px));
  margin-inline: auto;
  padding-inline: max(5vw, var(--space-16));
}

main {
  flex: 1;
  padding-block: clamp(24px, 4vw, 48px) var(--space-48);
}

/* They only get the keyboard from a link, to read on from there. */
main:focus,
#page-title:focus {
  outline: none;
}

/* No height of its own, so nothing on the page moves when it comes and goes. */
.not-saved {
  position: sticky;
  z-index: 30;
  top: var(--space-8);
  display: flex;
  justify-content: center;
  height: 0;
  pointer-events: none;
}

.not-saved span {
  height: fit-content;
  padding: var(--space-4) var(--space-14);
  border: 1.5px solid var(--line);
  border-radius: var(--radius-control);
  background: var(--card);
  color: var(--muted);
  font: var(--text-small);
  transform: translateY(calc(-1 * var(--space-30)));
}

.notices {
  display: grid;
  gap: var(--space-10);
}

.notices:not(:empty) {
  margin-bottom: var(--space-20);
}

.read-aloud {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: 0;
  overflow: hidden;
  clip-path: inset(50%);
}

footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-10) var(--space-20);
  padding-block: var(--space-16) var(--space-30);
  color: var(--muted);
  font: var(--text-small);
  overflow-wrap: anywhere;
}

.own {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-10) var(--space-20);
}

.own a {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  color: var(--ink);
  text-underline-offset: 3px;
}

.own a:hover {
  color: var(--hover);
}

.waiting {
  position: fixed;
  z-index: 60;
  right: var(--space-12);
  bottom: var(--space-20);
  left: var(--space-12);
  display: flex;
  justify-content: center;
  pointer-events: none;
}

.waiting span {
  padding: var(--space-10) var(--space-18);
  border-radius: var(--radius-card);
  background: var(--ink);
  box-shadow: var(--shadow-toast);
  color: var(--bg);
}
</style>
