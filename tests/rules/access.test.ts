// Nobody but the owner may reach a user's data, and nothing outside the known places can be used.
import {
  initializeTestEnvironment,
  type RulesTestContext,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { USER_COLLECTIONS } from '../../src/data/collections'
import oddRules from '../fixtures/rules/odd.rules?raw'
import { book, documents, expectAllowed, expectDenied, openDatabase, rules } from './database'
import { matchPaths } from './matchPaths'

type Database = ReturnType<RulesTestContext['firestore']>
type Sample = (typeof documents)[number]

const home = 'users/anna'
let environment: RulesTestEnvironment
let owner: Database
let stranger: Database
let signedOut: Database

beforeAll(async () => {
  environment = await openDatabase('demo-rules-access')
  owner = environment.authenticatedContext('anna').firestore()
  stranger = environment.authenticatedContext('bo').firestore()
  signedOut = environment.unauthenticatedContext().firestore()
})
beforeEach(() => environment.clearFirestore())
afterAll(() => environment.cleanup())

/** Writes without asking the rules. */
const store = (path: string, data: object) =>
  environment.withSecurityRulesDisabled((context) => context.firestore().doc(path).set(data))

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

  describe('however it is written', () => {
    const root = '/databases/<database>/documents'

    it('as long as the language allows it', async () => {
      // The database reads them, so every form in the file is legal.
      const odd = await initializeTestEnvironment({ projectId: 'demo-odd-rules', firestore: { rules: oddRules } })
      await odd.cleanup()
      expect(matchPaths(oddRules)).toEqual([
        root,
        ...['plain', 'glued', 'spaces', 'lines', 'comments', 'first', 'second'].map((name) => `${root}/${name}/<id>`),
        `${root}/match/<id>/deep-er/<rest=**>`,
        `${root}/match/<id>/deep-er/<rest=**>/inside/<x>`,
        `${root}/strings/<id>`,
        `${root}/last/<id>`,
      ])
    })

    it.each([
      ["match /'photos'/{id} { allow read; }"],
      ['match /photos/{id} { allow read; }}'],
      ['match /photos/{id} { allow read;'],
      ["match /photos/{id} { allow read: if 'open; }"],
    ])('and is red for what the test does not understand: %s', (code) => {
      expect(() => matchPaths(code)).toThrow('does not understand')
    })
  })
})
