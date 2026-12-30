import { TEST_USER } from '../../scripts/seed.mjs'
import { useAuth } from '../data/auth'
import { connect } from '../data/firebase'
import { signInToPractice } from './practiceSignIn'

// It must never be sent anywhere but to the emulator on this machine.
if (connect().auth.emulatorConfig?.host !== '127.0.0.1') throw new Error('The practice login is only for the emulator.')

const { user, ready, signIn } = useAuth()
await signInToPractice({
  user,
  ready,
  signIn: () => signIn(TEST_USER.email, TEST_USER.password),
  storage: sessionStorage,
})
