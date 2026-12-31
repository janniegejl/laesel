<script setup lang="ts">
import { nextTick, ref, useTemplateRef } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { useAuth } from '../../data/auth'
import { signInProviders } from '../../data/environment'
import { AppError } from '../../logic/appError'
import { WELCOME } from '../../logic/signInPath'
import { auth as authTexts } from '../../texts/auth'
import { errorText } from '../../texts/errorText'
import { signIn as texts } from '../../texts/signIn'
import AppButton from '../atoms/AppButton.vue'
import ProviderButton from '../atoms/ProviderButton.vue'
import TextField from '../atoms/TextField.vue'
import WavingDonkey from '../molecules/WavingDonkey.vue'
import PageLayout from '../templates/PageLayout.vue'

// App.vue takes her to the page she wanted when she is signed in, also when that happens in another tab.
type Mode = 'sign-in' | 'sign-up' | 'reset'

const { signIn, signUp, signInWith, sendPasswordReset } = useAuth()
// The front page asks for the form for a new account in the address.
const mode = ref<Mode>(useRoute().query.mode === 'sign-up' ? 'sign-up' : 'sign-in')
const email = ref('')
const passcode = ref('')
const error = ref('')
const isResetSent = ref(false)
const isBusy = ref(false)

const emailField = useTemplateRef('emailField')
const passcodeField = useTemplateRef('passcodeField')
/** What a screen reader has to be told, as the page changes around the keyboard. */
const told = ref('')

function change(to: Mode) {
  mode.value = to
  error.value = ''
  isResetSent.value = false
  told.value = texts.title[to]
  // The button she used is gone.
  emailField.value?.focus()
}

/** The buttons could not be used meanwhile, so the keyboard has lost its place. */
async function giveBackKeyboard(before: Element | null, problem: unknown) {
  await nextTick()
  if (problem instanceof AppError && problem.code === 'wrong-credentials') passcodeField.value?.focus()
  else if (before instanceof HTMLElement) before.focus()
}

/** Calls `work` at once: a browser only lets Google and Apple open their window straight from the click. */
async function attempt(work: () => Promise<void>) {
  if (isBusy.value) return
  const before = document.activeElement
  isBusy.value = true
  error.value = ''
  isResetSent.value = false
  told.value = texts.busy[mode.value]
  try {
    await work()
  } catch (problem) {
    error.value = errorText(problem)
    void giveBackKeyboard(before, problem)
  } finally {
    isBusy.value = false
    told.value = ''
  }
}

const WORK: Readonly<Record<Mode, () => Promise<void>>> = {
  'sign-in': () => signIn(email.value.trim(), passcode.value),
  'sign-up': () => signUp(email.value.trim(), passcode.value),
  reset: async () => {
    await sendPasswordReset(email.value.trim())
    isResetSent.value = true
  },
}
</script>

<template>
  <PageLayout :title="texts.title[mode]" is-title-hidden is-plain>
    <div class="sign-in">
      <WavingDonkey />
      <h1 class="name">
        <RouterLink :to="WELCOME">{{ texts.name }}</RouterLink>
      </h1>
      <p v-if="mode !== 'sign-in'" class="mode" aria-hidden="true">{{ texts.title[mode] }}</p>
      <p class="read-aloud" role="status">{{ told }}</p>
      <p v-if="mode === 'reset'" class="help">{{ texts.resetHelp }}</p>
      <form novalidate @submit.prevent="attempt(WORK[mode])">
        <TextField
          ref="emailField"
          v-model="email"
          :label="authTexts.email"
          type="email"
          name="email"
          autocomplete="username"
        />
        <TextField
          v-if="mode !== 'reset'"
          ref="passcodeField"
          v-model="passcode"
          :label="authTexts.passcode"
          type="password"
          name="password"
          :autocomplete="mode === 'sign-up' ? 'new-password' : 'current-password'"
        />
        <!-- On the page all the time, so what comes in it is read aloud. -->
        <div role="alert">
          <p v-if="error" class="error">{{ error }}</p>
        </div>
        <div role="status">
          <p v-if="isResetSent">{{ authTexts.resetSent }}</p>
        </div>
        <AppButton variant="primary" type="submit" :disabled="isBusy">
          <template v-if="isBusy">{{ texts.busy[mode] }}</template>
          <template v-else>{{ mode === 'reset' ? texts.sendReset : texts.title[mode] }}</template>
        </AppButton>
      </form>

      <template v-if="mode !== 'reset' && signInProviders.length > 0">
        <ProviderButton
          v-for="provider in signInProviders"
          :key="provider"
          :provider="provider"
          :disabled="isBusy"
          @click="attempt(() => signInWith(provider))"
        />
      </template>

      <div class="others">
        <button v-if="mode === 'sign-in'" type="button" @click="change('reset')">{{ authTexts.forgotPassword }}</button>
        <button v-if="mode === 'sign-in'" type="button" @click="change('sign-up')">{{ authTexts.signUp }}</button>
        <button v-else type="button" @click="change('sign-in')">{{ authTexts.signIn }}</button>
      </div>
    </div>
  </PageLayout>
</template>

<style scoped>
.sign-in,
form {
  display: grid;
  gap: var(--space-14);
}

.sign-in {
  width: 100%;
  max-width: 340px;
  margin-inline: auto;
}

.name {
  font: 600 48px var(--font-title);
  text-align: center;
}

.name a {
  color: var(--ink);
  text-decoration: none;
}

.mode {
  font: 600 22px var(--font-title);
  text-align: center;
}

p {
  margin: 0;
}

.read-aloud {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: 0;
  overflow: hidden;
  clip-path: inset(50%);
}

.help {
  color: var(--muted);
}

.others {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: var(--space-10);
}

.error {
  color: var(--error);
}

.others button {
  min-height: 44px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--ink);
  text-decoration: underline;
  text-underline-offset: 3px;
}

.others button:hover {
  color: var(--hover);
}
</style>
