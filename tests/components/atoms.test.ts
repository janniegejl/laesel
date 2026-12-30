import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, expect, it } from 'vitest'
import StarRating from '../../src/components/atoms/StarRating.vue'
import TextField from '../../src/components/atoms/TextField.vue'
import { bookForm as texts } from '../../src/texts/bookForm'
import { get } from './user'

enableAutoUnmount(afterEach)

it('a field is read aloud with what is wrong, beside what the page itself has tied to it', async () => {
  const problem = texts.problem(texts.title, { kind: 'missing-title' })
  const field = mount(TextField, {
    props: { label: texts.title, modelValue: '' },
    attrs: { 'aria-describedby': 'hint' },
    attachTo: document.body,
  })
  const input = get(field, 'field', texts.title)
  expect(input.attributes('aria-describedby')).toBe('hint')
  await field.setProps({ error: problem })
  const [hint, error] = input.attributes('aria-describedby')?.split(' ') ?? []
  expect(hint).toBe('hint')
  expect(document.getElementById(error ?? '')?.textContent).toBe(problem)
  expect(input.attributes('aria-invalid')).toBe('true')
})

// The browser itself moves between radio buttons with the arrow keys when they share a name.
it('the stars are one group for the arrow keys, and never share it with another rating on the page', () => {
  const page = mount({
    components: { StarRating },
    template: '<StarRating label="a" :model-value="1" /><StarRating label="b" :model-value="2" />',
  })
  const groups = page
    .findAll('fieldset')
    .map((one) => new Set(one.findAll('input').map((star) => star.attributes('name'))))
  expect(groups.map(({ size }) => size)).toEqual([1, 1])
  expect(groups[0]).not.toEqual(groups[1])
})
