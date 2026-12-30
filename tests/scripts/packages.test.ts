import { readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { run as packages } from '../../scripts/checks/packages.mjs'
import { createProject, removeProjects, repo, write } from './project'

afterAll(removeProjects)

const FOLDER = 'scripts/firebase-tools'

const vue = {
  version: '3.5.48',
  resolved: 'https://registry.npmjs.org/vue/-/vue-3.5.48.tgz',
  integrity: `sha512-${'a'.repeat(86)}==`,
}

/** A project with vue in its list of packages. */
function createWithVue({
  entry = {},
  places = {},
  own = {},
}: Partial<Record<'entry' | 'places' | 'own', object>> = {}) {
  const root = createProject()
  const lock = { lockfileVersion: 3, packages: { '': {}, 'node_modules/vue': { ...vue, ...entry }, ...places } }
  write(root, 'package.json', JSON.stringify({ name: 'laesel', dependencies: { vue: '3.5.48' }, ...own }))
  write(root, 'package-lock.json', JSON.stringify(lock))
  return root
}

const check = async (changes?: Parameters<typeof createWithVue>[0]) =>
  (await packages({ root: createWithVue(changes), tools: new Map() }))
    .map(({ message }: { message: string }) => message)
    .join('\n')

describe('packages', () => {
  it('accepts the real list and an ordinary package', async () => {
    expect(await packages({ root: repo })).toEqual([])
    expect(await check()).toBe('')
  })

  it.each<[string, object, string]>([
    ['from a stranger', { resolved: 'https://example.com/vue-3.5.48.tgz' }, 'example.com'],
    ['from a server on the machine', { resolved: 'http://127.0.0.1/vue.tgz' }, '127.0.0.1'],
    ['that is another one on npm', { resolved: 'https://registry.npmjs.org/evil/-/evil-3.5.48.tgz' }, '/evil/'],
    ['of another version', { resolved: 'https://registry.npmjs.org/vue/-/vue-3.5.47.tgz' }, '3.5.47'],
    [
      'with another name inside',
      { name: 'evil', resolved: 'https://registry.npmjs.org/evil/-/evil-3.5.48.tgz' },
      'i virkeligheden evil',
    ],
    ['without an address', { resolved: undefined }, 'ukendt sted'],
    ['without a checksum', { integrity: undefined }, 'kontrolsum'],
    ['with a weak checksum', { integrity: 'sha1-2jmj7l5rSw0yVb/vlWAYkK/YBwk=' }, 'kontrolsum'],
    ['that is a folder', { link: true, resolved: 'tools/vue' }, 'er en mappe'],
  ])('refuses a package %s', async (_, entry, message) => {
    expect(await check({ entry })).toContain(message)
  })

  it('also looks at the packages inside other packages and at folders of the project', async () => {
    const inside = { 'node_modules/a/node_modules/vue': { ...vue, resolved: 'https://example.com/x.tgz' } }
    expect(await check({ places: inside })).toContain('node_modules/a/node_modules/vue')
    expect(await check({ places: { 'tools/x': { version: '1.0.0' } } })).toContain('tools/x er en mappe')
  })

  it.each(['npm:evil@3.5.48', 'https://example.com/vue.tgz', 'github:evil/vue', 'file:tools/vue', '^3.5.48', 'latest'])(
    'refuses %s as a version',
    async (version) => {
      expect(await check({ own: { devDependencies: { vue: version } } })).toContain('bestemt version')
    },
  )

  it.each(['overrides', 'workspaces', 'prettier', 'postcss', 'bundleDependencies', 'imports'])(
    'refuses the field %s in package.json',
    async (field) => {
      expect(await check({ own: { [field]: {} } })).toContain(`Feltet ${field}`)
    },
  )

  it('refuses the other kind of list, which npm would use instead', async () => {
    const root = createWithVue()
    write(root, 'npm-shrinkwrap.json', '{}')
    expect(await packages({ root, tools: new Map() })).toMatchObject([{ file: 'npm-shrinkwrap.json' }])
  })

  it('holds the check tools at the version in the protected file, in both lists', async () => {
    const tools = new Map([['vue', '3.5.48']])
    const own = { dependencies: {}, devDependencies: { vue: '3.5.48' } }
    expect(await packages({ root: createWithVue({ own }), tools })).toEqual([])
    const older = { ...vue, version: '3.5.47', resolved: vue.resolved.replace('48', '47') }
    for (const changes of [{ own: { devDependencies: { vue: '3.5.47' } } }, { own, entry: older }, { own: {} }]) {
      expect(await packages({ root: createWithVue(changes), tools })).toMatchObject([{ file: 'package.json' }])
    }
  })

  // The deploy installs these beside the access to Google, and from this folder only.
  describe('the locked folder for the deploy', () => {
    const tools = new Map([['firebase-tools', '16.0.1']])
    const firebase = {
      version: '16.0.1',
      resolved: 'https://registry.npmjs.org/firebase-tools/-/firebase-tools-16.0.1.tgz',
      integrity: vue.integrity,
    }
    const createWithFolder = (version = '16.0.1', entry: object = {}) => {
      const root = createWithVue({
        own: { devDependencies: { 'firebase-tools': '16.0.1' } },
        places: { 'node_modules/firebase-tools': firebase },
      })
      const packages = { '': {}, 'node_modules/firebase-tools': { ...firebase, ...entry } }
      write(root, `${FOLDER}/package.json`, JSON.stringify({ dependencies: { 'firebase-tools': version } }))
      write(root, `${FOLDER}/package-lock.json`, JSON.stringify({ lockfileVersion: 3, packages }))
      return root
    }

    it('is accepted when it fits the one in the root', async () => {
      expect(await packages({ root: createWithFolder(), tools })).toEqual([])
    })

    it('is held to the same version, in both of its files', async () => {
      const older = { version: '16.0.0', resolved: firebase.resolved.replace('16.0.1', '16.0.0') }
      for (const root of [createWithFolder('16.0.0'), createWithFolder('16.0.1', older)]) {
        expect(await packages({ root, tools })).toMatchObject([{ file: `${FOLDER}/package.json` }])
      }
    })

    it('is looked through like the other list', async () => {
      const root = createWithFolder('16.0.1', { resolved: 'https://example.com/x.tgz' })
      expect(await packages({ root, tools })).toMatchObject([{ file: `${FOLDER}/package-lock.json` }])
      write(root, `${FOLDER}/npm-shrinkwrap.json`, '{}')
      expect(await packages({ root, tools })).toHaveLength(2)
    })

    it('cannot be missing', async () => {
      const root = createWithFolder()
      rmSync(join(root, FOLDER), { recursive: true })
      await expect(packages({ root, tools })).rejects.toThrow(FOLDER)
    })

    it('has the same settings for npm as the root', () => {
      expect(readFileSync(join(repo, FOLDER, '.npmrc'), 'utf8')).toBe(readFileSync(join(repo, '.npmrc'), 'utf8'))
    })
  })

  it('leaves npm itself only the registry', () => {
    const settings = readFileSync(join(repo, '.npmrc'), 'utf8').split('\n')
    const locks = ['remote', 'git', 'file', 'directory'].map((kind) => `allow-${kind}=none`)
    expect(settings).toEqual(expect.arrayContaining(locks))
  })
})
