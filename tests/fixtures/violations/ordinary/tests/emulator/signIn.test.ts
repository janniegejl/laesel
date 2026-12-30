import { getAuth, signInWithEmailAndPassword } from 'firebase/auth'
import { expect, it } from 'vitest'
import { TEST_USER, seed } from '../../scripts/seed.mjs'

const { email, password } = TEST_USER

it('signs in with the practice login', async () => {
  await seed(9210)
  const { user } = await signInWithEmailAndPassword(getAuth(), email, password)
  expect(user.email).toBe(email)
})

it('refuses another password', async () => {
  const login = { email, password: `${TEST_USER.password}-wrong` }
  await expect(signInWithEmailAndPassword(getAuth(), login.email, login.password)).rejects.toThrow()
})
