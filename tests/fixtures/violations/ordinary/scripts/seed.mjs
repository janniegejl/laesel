// The practice login in the local emulator. It exists nowhere else.
export const TEST_USER = { email: 'anna@example.com', name: 'Anna', password: 'practice-only' }

/** Creates the practice login in the Auth emulator on this port of this machine. */
export async function seed(authPort) {
  const { email, name, password } = TEST_USER
  const address = `http://127.0.0.1:${authPort}/identitytoolkit.googleapis.com/v1/projects/demo-laesel/accounts`
  const answer = await fetch(address, {
    method: 'POST',
    // "owner" is the emulator's own word for an administrator.
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
    body: JSON.stringify({ email, password, displayName: name, emailVerified: true }),
    signal: AbortSignal.timeout(10_000),
  })
  if (!answer.ok) throw new Error(`the practice login was not created: ${await answer.text()}`)
}
