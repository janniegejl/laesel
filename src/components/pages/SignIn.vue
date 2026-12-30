<script setup lang="ts">
import { ref } from 'vue'
import { useAuth } from '../../data/auth'
import { auth as authTexts } from '../../texts/auth'
import { errorText } from '../../texts/errorText'
import { signIn as texts } from '../../texts/signIn'
import AppButton from '../atoms/AppButton.vue'
import TextField from '../atoms/TextField.vue'
import PageLayout from '../templates/PageLayout.vue'

// App.vue takes her to the page she wanted when she is signed in, also when that happens in another tab.
type Mode = 'sign-in' | 'sign-up' | 'reset'

const { signIn, signUp, signInWithGoogle, sendPasswordReset } = useAuth()
const mode = ref<Mode>('sign-in')
const email = ref('')
const passcode = ref('')
const error = ref('')
const isResetSent = ref(false)
const isBusy = ref(false)

function change(to: Mode) {
  mode.value = to
  error.value = ''
  isResetSent.value = false
}

/** Calls `work` at once: a browser only lets Google open its window straight from the click. */
async function attempt(work: () => Promise<void>) {
  if (isBusy.value) return
  isBusy.value = true
  error.value = ''
  isResetSent.value = false
  try {
    await work()
  } catch (problem) {
    error.value = errorText(problem)
  } finally {
    isBusy.value = false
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
  <PageLayout :title="texts.title[mode]">
    <div class="sign-in">
      <p v-if="mode === 'reset'" class="help">{{ texts.resetHelp }}</p>
      <form novalidate @submit.prevent="attempt(WORK[mode])">
        <TextField v-model="email" :label="authTexts.email" type="email" name="email" autocomplete="username" />
        <TextField
          v-if="mode !== 'reset'"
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
          {{ mode === 'reset' ? texts.sendReset : texts.title[mode] }}
        </AppButton>
      </form>

      <template v-if="mode !== 'reset'">
        <p class="or">{{ texts.or }}</p>
        <AppButton class="google" variant="ghost" :disabled="isBusy" @click="attempt(signInWithGoogle)">
          {{ authTexts.signInWithGoogle }}
        </AppButton>
      </template>

      <div class="others">
        <button v-if="mode === 'sign-in'" type="button" @click="change('reset')">{{ authTexts.forgotPassword }}</button>
        <p v-if="mode === 'sign-in'">
          {{ texts.noUser }} <button type="button" @click="change('sign-up')">{{ authTexts.signUp }}</button>
        </p>
        <p v-else>
          {{ texts.hasUser }} <button type="button" @click="change('sign-in')">{{ authTexts.signIn }}</button>
        </p>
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
  max-width: 420px;
}

p {
  margin: 0;
}

.help,
.or,
.others {
  color: var(--muted);
}

.or {
  text-align: center;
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
