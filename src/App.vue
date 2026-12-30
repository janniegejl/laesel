<script setup lang="ts">
import { watch } from 'vue'
import { RouterView, useRoute, useRouter } from 'vue-router'
import { useAccountEnding } from './composables/useAccountEnding'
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
const { hasUnsavedChanges } = useLibrary()
const { drafts } = useKeptDrafts()
const { clear } = useToast()
const { ending } = useAccountEnding()
const { isLeaving, stay } = useSafeExit({ clearMessage: clear, hasDraft: () => drafts.value.length > 0 })

// She can also be signed in or out in another tab. The page is never loaded again for that: what is not saved is only here.
watch(
  () => user.value?.uid,
  (uid) => {
    if (uid) ending.value = null
    if (isLeaving.value) return
    stay()
    clear()
    // The router decides again whether she may see this page. Before the first page it does so by itself.
    const { path, query, hash, matched } = route
    if (matched.length > 0) void router.replace({ path, query, hash, force: true })
  },
)
useCloseWarning(
  () => !isLeaving.value && (hasUnsavedChanges.value || drafts.value.length > 0 || running.value !== null),
)

/** Finding out whether she is signed in is mostly too quick to be told about. */
const isSlow = useDelayed(() => route.matched.length === 0, 700)
</script>

<template>
  <!-- A new page for each user, so nothing of the one before is left in it. -->
  <RouterView :key="user?.uid" />
  <p v-if="isSlow" class="starting" role="status">{{ layout.starting }}</p>
</template>

<style scoped>
.starting {
  padding: var(--space-48) max(5vw, var(--space-16));
  color: var(--muted);
}
</style>
