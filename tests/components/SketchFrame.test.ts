import { mount } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'
import { h, ref } from 'vue'
import SketchFrame from '../../src/dev/SketchFrame.vue'
import { sketches as texts } from '../../src/texts/sketches'
import { settle } from './user'

const show = async (load: () => Promise<{ default: object }>) => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const page = mount(SketchFrame, { props: { load } })
  await settle()
  return page
}
const sketch = (setup: () => () => unknown) => () => Promise.resolve({ default: { setup } })

it.each([
  ['cannot be read', () => Promise.reject(new Error('No such file'))],
  [
    'cannot be drawn',
    sketch(() => () => {
      throw new Error('Half written')
    }),
  ],
])('says in Danish that a sketch is not finished when it %s', async (_, load) => {
  expect((await show(load)).text()).toBe(texts.unfinished)
})

it('keeps the picture when only a button in it does not work', async () => {
  const count = ref(0)
  const press = () => {
    count.value += 1
    throw new Error('Not made yet')
  }
  const page = await show(sketch(() => () => h('button', { onClick: press }, String(count.value))))
  await page.get('button').trigger('click')
  expect(page.text()).toBe('1')
})
