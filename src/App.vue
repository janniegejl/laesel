<script setup lang="ts">
import { watch } from 'vue'
import { RouterView, useRoute, useRouter } from 'vue-router'
import AppButton from './components/atoms/AppButton.vue'
import { useAccountEnding } from './composables/useAccountDeletion'
import { useCloseWarning } from './composables/useCloseWarning'
import { useDelayed } from './composables/useDelayed'
import { useKeptDrafts } from './composables/useKeptDrafts'
import { useSafeExit } from './composables/useSafeExit'
import { useToast } from './composables/useToast'
import { useAuth } from './data/auth'
import { useLibrary } from './data/library'
import { running } from './data/running'
import { layout } from './texts/layout'

const route = useRoute()
const router = useRouter()
const { user } = useAuth()
const { hasUnsavedChanges, hasRefusedChanges } = useLibrary()
const { hasText, release, keepOffered } = useKeptDrafts()
const hasDraft = () => hasText.value || hasRefusedChanges.value
const { clear } = useToast()
const { ending } = useAccountEnding()
const { isWaiting, question, isLeaving, stay } = useSafeExit({ clearMessage: clear, hasDraft })

// She can also be signed in or out in another tab. The page is never loaded again for that: what is not saved is only here.
watch(
  () => user.value?.uid,
  (uid) => {
    if (uid) ending.value = null
    // Before the message is taken away: it can be the only place that has what she wrote.
    keepOffered()
    if (isLeaving.value) return
    stay()
    clear()
    // The router decides again whether she may see this page. Before the first page it does so by itself.
    const { path, query, hash, matched } = route
    if (matched.length > 0) void router.replace({ path, query, hash, force: true })
  },
)
// She was about to leave, and is still here. What stood behind Fortryd in the message is opened again.
watch(
  () => isWaiting.value || question.value !== null || isLeaving.value,
  (isGoing) => {
    if (!isGoing) release()
  },
)
useCloseWarning(() => !isLeaving.value && (hasUnsavedChanges.value || hasDraft() || running.value !== null))

/** Finding out whether she is signed in can stop without an error, for example when a script from Google never comes. */
const isStarting = () => route.matched.length === 0
const isSlow = useDelayed(isStarting, 10_000)
const loadAgain = () => location.reload()
</script>

<template>
  <!-- A new page for each user, so nothing of the one before is left in it. -->
  <RouterView :key="user?.uid" />
  <!-- As in index.html, which stands here until now. -->
  <div v-if="isStarting()" class="starting">
    <p role="status">{{ isSlow ? layout.startingSlowly : layout.starting }}</p>
    <AppButton v-if="isSlow" variant="ghost" @click="loadAgain">{{ layout.loadAgain }}</AppButton>
  </div>
</template>
