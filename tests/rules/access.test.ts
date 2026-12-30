// Nobody but the owner may reach a user's data, and nothing outside the known places can be used.
import type { RulesTestContext, RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { USER_COLLECTIONS } from '../../src/data/collections'
import { book, documents, expectAllowed, expectDenied, openDatabase, rules } from './database'

type Database = ReturnType<RulesTestContext['firestore']>
type Sample = (typeof documents)[number]

const home = 'users/anna'
let environment: RulesTestEnvironment
let owner: Database
let stranger: Database
let signedOut: Database

beforeAll(async () => {
  environment = await openDatabase()
  owner = environment.authenticatedContext('anna').firestore()
  stranger = environment.authenticatedContext('bo').firestore()
  signedOut = environment.unauthenticatedContext().firestore()
})
beforeEach(() => environment.clearFirestore())
afterAll(() => environment.cleanup())

/** Writes without asking the rules. */
const store = (path: string, data: object) =>
  environment.withSecurityRulesDisabled((context) => context.firestore().doc(path).set(data))

/** Every place the rules mention, with the places around it: a match stands inside others. */
function matchPaths(source: string) {
  const code = source
    .replace(/'[^'\n]*'|"[^"\n]*"|\/\/.*|\/\*[^]*?\*\//g, '')
    // So that the only braces left are those around a block.
    .replace(/\/\{([^}]*)\}/g, '/<$1>')
  const paths: string[] = []
  const around: string[] = []
  for (const [found, path = ''] of code.matchAll(/\bmatch\s+([^\s{]+)\s*\{|[{}]/g)) {
    if (found === '}') around.pop()
    else around.push(path)
    if (path) paths.push(around.join(''))
  }
  return paths
}

const operations = {
  get: (database: Database, { collection, id }: Sample) => database.doc(`${home}/${collection}/${id}`).get(),
  list: (database: Database, { collection }: Sample) => database.collection(`${home}/${collection}`).get(),
  create: (database: Database, { collection, id, data }: Sample) =>
    database.doc(`${home}/${collection}/${id}`).set(data),
  update: (database: Database, { collection, id, change }: Sample) =>
    database.doc(`${home}/${collection}/${id}`).update(change),
  delete: (database: Database, { collection, id }: Sample) => database.doc(`${home}/${collection}/${id}`).delete(),
}

describe.each(documents)('$collection/$id', (sample) => {
  it.each(['get', 'list', 'create', 'update', 'delete'] as const)('only lets the owner %s', async (name) => {
    const operation = operations[name]
    if (name !== 'create') await store(`${home}/${sample.collection}/${sample.id}`, sample.data)
    await expectDenied(operation(stranger, sample))
    await expectDenied(operation(signedOut, sample))
    await expectAllowed(operation(owner, sample))
  })
})

describe('everything else is closed, also to the owner', () => {
  it.each([
    ['the user itself', home],
    ['an unknown collection', `${home}/notes/book-1`],
    ['something below a book', `${home}/books/book-1/notes/book-1`],
    ['a collection outside the users', 'books/book-1'],
  ])('%s', async (_, path) => {
    await store(path, book)
    await expectDenied(owner.doc(path).get())
    await expectDenied(owner.doc(path).set(book))
    await expectDenied(owner.doc(path).delete())
  })

  it('a new kind of setting', async () => {
    await expectDenied(owner.doc(`${home}/settings/theme`).set({}))
    await expectDenied(owner.doc(`${home}/settings/theme`).set({ legacy: '{}' }))
  })

  it('the list of users', async () => {
    await expectDenied(owner.collection('users').get())
  })

  it.each(USER_COLLECTIONS)('%s of all users at once', async (collection) => {
    await expectDenied(owner.collectionGroup(collection).get())
  })
})

describe('a new collection cannot be forgotten', () => {
  it('here, where each operation is tried on every collection', () => {
    expect(new Set(documents.map(({ collection }) => collection))).toEqual(new Set(USER_COLLECTIONS))
  })

  it('in USER_COLLECTIONS, which deleting an account goes through', () => {
    const root = '/databases/<database>/documents'
    expect(matchPaths(rules)).toEqual([
      root,
      `${root}/<document=**>`,
      `${root}/users/<uid>`,
      ...USER_COLLECTIONS.map((collection) => `${root}/users/<uid>/${collection}/<id>`),
    ])
  })
})
