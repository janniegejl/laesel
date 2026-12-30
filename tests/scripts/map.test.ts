import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createCheckedProject, removeProjects, run } from './project'

afterAll(removeProjects)

const vue = (imports: string[], setup = '') =>
  `<script setup lang="ts">\n${imports.join('\n')}\n${setup}</script>\n<template><div /></template>\n`
const use = (name: string, path: string) => `import ${name} from '${path}'`

// A small app of its own: a change to the real one must not turn these red.
const app = {
  'src/router.ts': [
    "import { createRouter } from 'vue-router'",
    use('MyBookshelf', './components/pages/MyBookshelf.vue'),
    "import { HOME } from './logic/paths'",
    'export const router = createRouter({ routes: [{ path: HOME, component: MyBookshelf }] })',
    "router.addRoute({ path: '/components', component: () => import('./components/pages/ComponentGallery.vue') })",
    '',
  ].join('\n'),
  'src/logic/paths.ts': "// Where the pages are. More about that.\nexport const HOME = '/'\n",
  'src/logic/types.ts': 'export interface Book {\n  title: string\n}\nexport type Id = string\n',
  'src/data/library.ts': 'export function useLibrary() {}\n',
  'src/composables/useForm.ts': "import { useLibrary } from '../data/library'\nexport const useForm = useLibrary\n",
  'src/components/pages/MyBookshelf.vue': vue([
    use('BookForm', '../organisms/BookForm.vue'),
    use('BookShelf', '../organisms/BookShelf.vue'),
    "import type { Book } from '../../logic/types'",
    "import type { useLibrary } from '../../data/library'",
  ]),
  'src/components/pages/ComponentGallery.vue': vue([]),
  'src/components/organisms/BookForm.vue': vue(["import { useForm } from '../../composables/useForm'"]),
  'src/components/organisms/BookShelf.vue': vue([use('BookCover', '../molecules/BookCover.vue')]),
  'src/components/molecules/BookCover.vue': vue([]),
  'tests/components/MyBookshelf.test.ts': "import Page from '../../src/components/pages/MyBookshelf.vue'\n",
  'tests/composables/useForm.test.ts': "await import('../../src/composables/useForm')\n",
}

describe('the map of the code', () => {
  let root: string
  const map = (...args: string[]) => run(root, ['scripts/map.mjs', ...args])
  const lineWith = (text: string, start: string) => text.split('\n').find((line) => line.startsWith(start)) ?? ''

  beforeAll(() => {
    root = createCheckedProject(app)
  })

  it('shows the pages with their routes, who uses what and who calls the data', async () => {
    const { status, stdout, stderr } = await map()
    expect(stderr).toBe('')
    expect(status).toBe(0)
    expect(lineWith(stdout, '- `/` MyBookshelf')).toMatch(/BookForm.*BookShelf/)
    expect(lineWith(stdout, '- `/components` ComponentGallery')).not.toBe('')
    expect(lineWith(stdout, '- BookCover')).toContain('BookShelf')
    expect(lineWith(stdout, '- paths')).toContain('Where the pages are.')
    expect(lineWith(stdout, '- types')).toContain('Book, Id')
    // A type that is imported calls nothing.
    expect(lineWith(stdout, '- library')).toMatch(/called by: composables\/useForm$/)
  })

  it('shows one piece: where it is, what it uses, what uses it, and its tests', async () => {
    const { stdout } = await map('BookCover')
    expect(stdout).toContain('src/components/molecules/BookCover.vue')
    expect(stdout).toContain('used by: src/components/organisms/BookShelf.vue')
    expect(stdout).not.toContain('BookForm')
    // It has no test of its own, so the ones that reach it through its users are named.
    expect(stdout).toContain('tests/components/MyBookshelf.test.ts')

    const form = (await map('useform')).stdout
    expect(form).toContain('uses: src/data/library.ts')
    expect(form).toContain('tests: tests/composables/useForm.test.ts')
  })

  it('says so when there is no such piece', async () => {
    const { status, stderr } = await map('Nothing')
    expect(status).toBe(1)
    expect(stderr).toContain('Nothing')
  })
})
