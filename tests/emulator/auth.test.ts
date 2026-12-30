import { inspect } from 'node:util'
import { FirebaseError } from 'firebase/app'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { toAppError, useAuth } from '../../src/data/auth'
import { errors } from '../../src/texts/errors'
import { PASSWORD, closeClients, rejectsWith, signUpNew } from './clients'

const { user, ready, signIn, signUp, signOut, sendPasswordReset } = useAuth()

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

describe('toAppError', () => {
  it.each([
    ['admin-restricted-operation', 'sign-up-closed'],
    // What a project that hides whether an address has a user answers, instead of the two in the test above.
    ['invalid-credential', 'wrong-credentials'],
    ['user-disabled', 'wrong-credentials'],
    ['too-many-requests', 'too-many-attempts'],
    ['network-request-failed', 'offline'],
    // Signing in with Google, which the emulator cannot show.
    ['popup-closed-by-user', 'popup-closed'],
    ['cancelled-popup-request', 'popup-closed'],
    ['popup-blocked', 'popup-closed'],
    ['account-exists-with-different-credential', 'email-in-use'],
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
