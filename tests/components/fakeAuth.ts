// Signing in without Firebase: vi.mock('../../src/data/auth', () => import('./fakeAuth'))
import { ref } from 'vue'
import { vi } from 'vitest'
import type { SignedInUser, UseAuth } from '../../src/data/auth'

export const anna: SignedInUser = { uid: 'anna', email: 'anna@example.com' }
export const bo: SignedInUser = { uid: 'bo', email: 'bo@example.com' }

/** Who is signed in. A test signs in and out, also "in another tab", by changing it. */
export const user = ref<SignedInUser | null>(null)
export const ready = ref(true)

export const calls = {
  signUp: vi.fn<UseAuth['signUp']>(() => Promise.resolve()),
  signIn: vi.fn<UseAuth['signIn']>(() => Promise.resolve()),
  signInWith: vi.fn<UseAuth['signInWith']>(() => Promise.resolve()),
  sendPasswordReset: vi.fn<UseAuth['sendPasswordReset']>(() => Promise.resolve()),
  signOut: vi.fn<UseAuth['signOut']>(() => {
    user.value = null
    return Promise.resolve()
  }),
}
export const useAuth = (): UseAuth => ({ user, ready, ...calls })
