<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import type { Credentials } from '../../logic/signInProviders'
import { account } from '../../texts/account'
import { auth } from '../../texts/auth'
import AppButton from '../atoms/AppButton.vue'
import ProviderButton from '../atoms/ProviderButton.vue'
import TextField from '../atoms/TextField.vue'
import ConfirmDialog from '../molecules/ConfirmDialog.vue'

const props = defineProps<{
  /** How she can show that it is her. */
  methods: readonly Credentials['method'][]
  /** What went wrong the last time. */
  error: string
  /** Said beside it, when an earlier attempt stopped half way. Can be empty. */
  stillInterrupted: string
}>()
/** She has said yes to the last question. It comes straight from the click, as the window of Google or Apple needs. */
const emit = defineEmits<{ remove: [credentials: Credentials] }>()

const texts = account.deletion
/** Open at once when an earlier attempt stopped half way. */
const isOpen = ref(props.error !== '')
watch(
  () => props.error,
  (error) => {
    if (error) isOpen.value = true
  },
)
const passcode = ref('')
const isMissing = ref(false)
/** What the last question is about. */
const chosen = ref<Credentials>()

const providers = computed(() => props.methods.filter((method) => method !== 'password'))
/** Also when nothing is known, so she is never left without a way. */
const usesPassword = computed(() => props.methods.includes('password') || providers.value.length === 0)
const isWrongPassword = computed(() => usesPassword.value && props.error === texts.problems['wrong-credentials'])
const fieldError = computed(() => {
  if (isMissing.value) return texts.missingPassword
  return isWrongPassword.value ? props.error : ''
})

const root = useTemplateRef('root')
/** The button that was used is gone each time, so the keyboard goes on from what replaced it. */
async function toggle(open: boolean) {
  isOpen.value = open
  isMissing.value = false
  passcode.value = ''
  await nextTick()
  const next = open ? root.value : root.value?.querySelector('button')
  next?.focus()
}

function askWithPassword() {
  isMissing.value = passcode.value === ''
  if (!isMissing.value) chosen.value = { method: 'password', password: passcode.value }
}
/** Whatever the answer is, the password is not needed again, and is not left on the page. */
function finish() {
  chosen.value = undefined
  passcode.value = ''
}
function confirm() {
  if (chosen.value) emit('remove', chosen.value)
  finish()
}
</script>

<template>
  <div ref="root" class="delete-account" tabindex="-1">
    <AppButton v-if="!isOpen" variant="ghost" @click="toggle(true)">{{ texts.start }}</AppButton>
    <template v-else>
      <p>{{ texts.copyFirst }}</p>
      <!-- To save a copy. -->
      <slot />
      <form v-if="usesPassword" novalidate @submit.prevent="askWithPassword">
        <p>{{ texts.passwordHelp }}</p>
        <TextField
          v-model="passcode"
          :label="auth.passcode"
          type="password"
          name="password"
          autocomplete="current-password"
          :error="fieldError"
        />
        <AppButton variant="ghost" type="submit">{{ texts.withPassword }}</AppButton>
      </form>
      <template v-if="providers.length > 0">
        <p>{{ texts.providerHelp }}</p>
        <ProviderButton
          v-for="provider in providers"
          :key="provider"
          :provider="provider"
          @click="chosen = { method: provider }"
        />
      </template>
      <div role="alert">
        <p v-if="error && !isWrongPassword" class="error">{{ error }}</p>
        <p v-if="stillInterrupted" class="error">{{ stillInterrupted }}</p>
      </div>
      <AppButton variant="ghost" @click="toggle(false)">{{ texts.cancel }}</AppButton>
    </template>

    <ConfirmDialog
      v-if="chosen"
      :title="texts.askTitle"
      :message="texts.askMessage"
      :confirm-label="texts.confirm"
      :cancel-label="texts.keep"
      prominent="cancel"
      @confirm="confirm"
      @cancel="finish"
    />
  </div>
</template>

<style scoped>
.delete-account,
form {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  justify-items: start;
  gap: var(--space-14);
}

.delete-account:focus {
  outline: none;
}

.text-field {
  width: min(100%, 420px);
}

p {
  margin: 0;
}

.error {
  color: var(--error);
}
</style>
