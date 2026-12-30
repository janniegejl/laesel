import { inspect } from 'node:util'
import { FirebaseError } from 'firebase/app'
import * as firebaseAuth from 'firebase/auth'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { toAppError, useAuth } from '../../src/data/auth'
import { errors } from '../../src/texts/errors'
import { PASSWORD, closeClients, rejectsWith, signUpNew } from './clients'

// The windows of Google and Apple cannot be opened outside a browser. Everything around them is real.
vi.mock('firebase/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof firebaseAuth>()),
  signInWithPopup: vi.fn(),
}))

const { user, ready, signIn, signUp, signInWith, signOut, sendPasswordReset } = useAuth()

beforeEach(signOut)
afterAll(closeClients)

const codeOf = (work: Promise<unknown>) =>
  work.then(
    () => 'no error',
    (error: unknown) => (error as { code: string }).code,
  )

describe('useAuth', () => {
  it('signs up, out and in again, and knows the user as soon as the call is over', async () => {
    const { email, uid } = await signUpNew()
    expect(ready.value).toBe(true)
    expect(user.value).toEqual({ uid, email })
    await signOut()
    expect(user.value).toBeNull()
    await signIn(email, PASSWORD)
    expect(user.value).toEqual({ uid, email })
  })

  it('does not tell whether an email address has a user', async () => {
    const { email } = await signUpNew()
    await signOut()
    const unknown = 'nobody@example.com'
    expect(await codeOf(signIn(email, 'wrong-password'))).toBe('wrong-credentials')
    expect(await codeOf(signIn(unknown, 'wrong-password'))).toBe('wrong-credentials')
    expect(await codeOf(sendPasswordReset(email))).toBe('no error')
    expect(await codeOf(sendPasswordReset(unknown))).toBe('no error')
  })

  it('does not tell it in what the error keeps for finding mistakes either', async () => {
    const { email } = await signUpNew()
    await signOut()
    const told = [email, 'nobody@example.com'].map(async (address) => {
      const problem: unknown = await signIn(address, 'wrong-password').catch((thrown: unknown) => thrown)
      return inspect({ ...(problem as object), cause: (problem as Error).cause })
    })
    const [known, unknown] = await Promise.all(told)
    expect(known).toBe(unknown)
    expect(known).toContain('wrong-credentials')
  })

  it('explains why a user cannot be created', async () => {
    const { email } = await signUpNew()
    await rejectsWith(signUp(email, PASSWORD), 'email-in-use')
    await rejectsWith(signUp('new@example.com', '123'), 'weak-password')
    await rejectsWith(signUp('not-an-address', PASSWORD), 'invalid-email')
  })
})

describe('signing in with Google or Apple', () => {
  const { OAuthProvider, signInWithCredential, signInWithPopup } = firebaseAuth
  /** What the person does in the window. The emulator takes the claims as they are. */
  const choose = (sub: string, email: string, isVerified = true) =>
    vi.mocked(signInWithPopup).mockImplementation((auth, provider) => {
      const idToken = JSON.stringify({ sub, email, email_verified: isVerified })
      return signInWithCredential(auth, new OAuthProvider(provider.providerId).credential({ idToken }))
    })

  it.each(['google', 'apple'] as const)('gives the same user each time with %s', async (provider) => {
    const sub = crypto.randomUUID()
    choose(sub, `${sub}@privaterelay.appleid.com`)
    await signInWith(provider)
    const first = user.value
    expect(first?.email).toBe(`${sub}@privaterelay.appleid.com`)
    await signOut()
    await signInWith(provider)
    expect(user.value).toEqual(first)
  })

  it('shows the window of Apple in Danish and asks for no more than the address', async () => {
    choose(crypto.randomUUID(), `${crypto.randomUUID()}@example.com`)
    await signInWith('apple')
    const provider = vi.mocked(signInWithPopup).mock.lastCall?.[1] as firebaseAuth.OAuthProvider
    expect([provider.providerId, provider.getScopes(), provider.getCustomParameters()]).toEqual([
      'apple.com',
      ['email'],
      { locale: 'da_DK' },
    ])
  })

  it.each(['google', 'apple'] as const)('keeps the shelf of the same address with %s', async (provider) => {
    const { email, uid } = await signUpNew()
    await signOut()
    choose(crypto.randomUUID(), email)
    await signInWith(provider)
    expect(user.value?.uid).toBe(uid)
    await signOut()
    // Firebase takes away a password that nobody has shown to be hers. The text says what to try then.
    await rejectsWith(signIn(email, PASSWORD), 'wrong-credentials')
    expect(errors['wrong-credentials']).toContain('den måde, du plejer')
  })

  it('says what to do when the address belongs to a user who signs in in another way', async () => {
    const { email } = await signUpNew()
    await signOut()
    choose(crypto.randomUUID(), email, false)
    await rejectsWith(signInWith('google'), 'email-in-use')
    expect(user.value).toBeNull()
  })
})

describe('toAppError', () => {
  it.each([
    ['admin-restricted-operation', 'sign-up-closed'],
    // What a project that hides whether an address has a user answers, instead of the two in the test above.
    ['invalid-credential', 'wrong-credentials'],
    ['user-disabled', 'wrong-credentials'],
    ['too-many-requests', 'too-many-attempts'],
    ['network-request-failed', 'offline'],
    // Signing in with Google or Apple, which the emulator cannot show.
    ['popup-closed-by-user', 'popup-closed'],
    ['cancelled-popup-request', 'popup-closed'],
    ['popup-blocked', 'popup-closed'],
    ['account-exists-with-different-credential', 'email-in-use'],
    ['operation-not-allowed', 'way-not-open'],
    ['something-new', 'unknown'],
  ])('turns auth/%s into %s, which has a text', (code, expected) => {
    const error = toAppError(new FirebaseError(`auth/${code}`, 'In English'))
    expect(error.code).toBe(expected)
    expect(errors[error.code]).toMatch(/\.$/)
  })

  it('takes anything that is thrown', () => {
    expect(toAppError(undefined).code).toBe('unknown')
  })
})
