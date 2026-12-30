// The practice login in the local emulator, and the books it has the first time. They exist nowhere else.
import { PRACTICE_BOOKS, PRACTICE_DOG_EARS } from './practice-books.mjs'

export const TEST_USER = { email: 'anna@example.com', name: 'Anna', password: 'practice-only' }

const PROJECT = 'projects/demo-laesel'
const DOCUMENTS = `${PROJECT}/databases/(default)/documents`

/** Asks an emulator on this machine. Without `body` it only reads. */
async function ask(port, path, body) {
  const answer = await fetch(`http://127.0.0.1:${port}/${path}`, {
    method: body ? 'POST' : 'GET',
    // "owner" is the emulator's own word for an administrator.
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  })
  if (!answer.ok) throw new Error(`the practice login or its books were not created: ${await answer.text()}`)
  return answer.json()
}

/** The id of the practice login, which is created if it is missing. */
async function findOrCreateUser(port) {
  const accounts = `identitytoolkit.googleapis.com/v1/${PROJECT}/accounts`
  const { email, name, password } = TEST_USER
  const { users } = await ask(port, `${accounts}:lookup`, { email: [email] })
  if (users?.length > 0) return users[0].localId
  return (await ask(port, accounts, { email, password, displayName: name, emailVerified: true })).localId
}

/** A value the way the database's web address wants it. */
function toValue(value) {
  if (typeof value === 'string') return { stringValue: value }
  if (typeof value === 'boolean') return { booleanValue: value }
  if (typeof value === 'number') return { integerValue: value }
  if (Array.isArray(value)) return { arrayValue: { values: value.map(toValue) } }
  return { mapValue: { fields: toFields(value) } }
}

const toFields = (data) => Object.fromEntries(Object.entries(data).map(([name, value]) => [name, toValue(value)]))

/** Creates the practice login and its books in the emulators on these ports. Touches nothing if it has a book. */
export async function seed({ auth, firestore }) {
  const user = `${DOCUMENTS}/users/${await findOrCreateUser(auth)}`
  const { documents } = await ask(firestore, `v1/${user}/books?pageSize=1`)
  if (documents) return
  const write = (list) => (data) => ({ update: { name: `${user}/${list}/${data.id}`, fields: toFields(data) } })
  const writes = [...PRACTICE_BOOKS.map(write('books')), ...PRACTICE_DOG_EARS.map(write('dogEars'))]
  // All in one, so an interrupted start does not leave a few books, which would keep the rest away.
  await ask(firestore, `v1/${DOCUMENTS}:commit`, { writes })
}
