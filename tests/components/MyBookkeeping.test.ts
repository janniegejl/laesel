// Bogholderi, with an imitation of the database.
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { StoredBook } from '../../src/logic/types'
import { bookkeeping as texts } from '../../src/texts/bookkeeping'
import { anna, user } from './fakeAuth'
import { goalsNow, startWith } from './fakeLibrary'
import { fill, settle } from './user'

vi.mock('../../src/data/auth', () => import('./fakeAuth'))
vi.mock('../../src/data/library', () => import('./fakeLibrary'))

const { default: App } = await import('../../src/App.vue')
const { router } = await import('../../src/router')

const year = new Date().getFullYear()
const haven: StoredBook = { id: 'a', title: 'Haven', status: 'read', finished: `${year}-01-01` }

let app: VueWrapper
beforeEach(async () => {
  user.value = anna
  startWith([haven])
  await router.replace('/bookkeeping')
  app = mount(App, { attachTo: document.body, global: { plugins: [router] } })
  await settle()
})
afterEach(async () => {
  app.unmount()
  await settle()
})

describe('the goal', () => {
  it('is saved for the year she looks at', async () => {
    await fill(app, texts.goal.label(year), '30')

    expect(goalsNow.value?.goalsByYear).toEqual({ [year]: 30 })
  })

  it('is not saved when it is not a whole number over 0', async () => {
    await fill(app, texts.goal.label(year), '0')

    expect(goalsNow.value).toBeNull()
  })
})
