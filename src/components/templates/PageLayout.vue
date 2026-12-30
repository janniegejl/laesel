<script setup lang="ts">
import { computed, nextTick, onMounted, ref, useTemplateRef, watch, watchEffect } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { useAccountEnding } from '../../composables/useAccountDeletion'
import { useDelayed } from '../../composables/useDelayed'
import { useKeptDrafts } from '../../composables/useKeptDrafts'
import { useSafeExit } from '../../composables/useSafeExit'
import { useToast } from '../../composables/useToast'
import { useAuth } from '../../data/auth'
import { appVersion, environment } from '../../data/environment'
import { useLibrary } from '../../data/library'
import { ACCOUNT, HOME } from '../../logic/signInPath'
import { account } from '../../texts/account'
import { auth } from '../../texts/auth'
import { bookshelf } from '../../texts/bookshelf'
import { errorText } from '../../texts/errorText'
import { layout as texts } from '../../texts/layout'
import { noticesOf } from '../../texts/notices'
import AppButton from '../atoms/AppButton.vue'
import PageTitle from '../atoms/PageTitle.vue'
import AppToast from '../molecules/AppToast.vue'
import ConfirmDialog from '../molecules/ConfirmDialog.vue'
import PageNotice from '../molecules/PageNotice.vue'
import TopMenu from '../organisms/TopMenu.vue'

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
}>()
/** She has followed a link to the page that is open already, so it starts afresh. */
const emit = defineEmits<{ restart: [] }>()

/** Only the pages that exist. A new one gets its line here. */
const PAGES = [{ label: bookshelf.menu.bookshelf, to: HOME }]
const MS_BEFORE_NOT_SAVED = 2000

const route = useRoute()
const { user } = useAuth()
const { books, error, hasUnsavedChanges } = useLibrary()
const { drafts, hasText, secure } = useKeptDrafts()
const toast = useToast()
const exit = useSafeExit({
  clearMessage: () => {
    // Until it is known whether she leaves. App.vue takes care of it then.
    secure()
    toast.clear()
  },
  hasDraft: () => hasText.value,
})
const { isWaiting, question } = exit
const { ending, runningText } = useAccountEnding()

const isNotSaved = useDelayed(() => hasUnsavedChanges.value, MS_BEFORE_NOT_SAVED)
const notices = computed(() => noticesOf(error.value, (id) => books.value.find((book) => book.id === id)?.title))
/** Her own are opened by Min bogreol as soon as it can. */
const hasOtherDraft = computed(() => drafts.value.some(({ uid }) => uid !== user.value?.uid))
/** Something here is not saved by being online again, only by the one who wrote it. */
const isKeeping = computed(() => hasText.value || notices.value.some(({ kind }) => kind === 'unsent'))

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

/** The message that the open dialog has shown. It is not to be read aloud again when the dialog is closed. */
const toldId = ref(0)
watch(
  toast.messageId,
  (id) => {
    if (props.hasDialog) toldId.value = id
  },
  // When it is known whether the dialog is still open.
  { flush: 'post' },
)
const isTold = computed(() => toast.messageId.value === toldId.value)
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
  <div class="page-layout">
    <!-- Nothing can be changed after she has asked to leave. -->
    <div class="page" :inert="isWaiting || Boolean(waitingFor)">
      <a class="skip" href="#content" @click.prevent="content?.focus()">{{ texts.skipToContent }}</a>
      <p v-if="environment === 'qa'" class="qa">{{ texts.qa(appVersion) }}</p>
      <TopMenu :items="user ? PAGES : []" :lead="lead ?? bookshelf.lead.start" @navigate="followLink">
        <template v-if="$slots.shelf" #default><slot name="shelf" /></template>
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
            <PageNotice v-if="hasOtherDraft" :message="texts.draftWaiting" />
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

      <AppToast
        :message="hasDialog || isTold ? '' : toast.message.value"
        :message-id="toast.messageId.value"
        :can-undo="toast.canUndo.value"
        @undo="toast.undo"
        @hold="toast.hold"
      />
      <AppToast
        v-if="!hasDialog && isTold"
        is-told
        :message="toast.message.value"
        :message-id="toast.messageId.value"
        :can-undo="toast.canUndo.value"
        @undo="toast.undo"
        @hold="toast.hold"
      />
    </div>
    <div class="waiting" role="status">
      <span v-if="isWaiting || waitingFor">{{ waitingFor || texts.waiting }}</span>
    </div>
    <ConfirmDialog
      v-if="question"
      :title="texts.leaving.title"
      :message="isKeeping ? texts.leaving.draftMessage : texts.leaving.message[question]"
      :confirm-label="texts.leaving.confirm[question]"
      :cancel-label="texts.leaving.stay"
      prominent="cancel"
      @confirm="exit.leave().catch(tell)"
      @cancel="stay"
    />
  </div>
</template>

<style scoped>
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
  padding-block: var(--space-36) var(--space-48);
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
  border-radius: var(--radius-button);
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
