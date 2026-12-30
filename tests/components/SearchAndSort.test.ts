import { mount } from '@vue/test-utils'
import { expect, it } from 'vitest'
import SearchAndSort from '../../src/components/molecules/SearchAndSort.vue'
import { bookshelf as texts } from '../../src/texts/bookshelf'

it('gives what is typed and the chosen filter to the page', async () => {
  const mounted = mount(SearchAndSort, {
    props: {
      counts: { all: 1204, reading: 2, read: 1202, want: 0 },
      status: 'all' as const,
      query: '',
      'onUpdate:status': (status) => mounted.setProps({ status }),
      'onUpdate:query': (query) => mounted.setProps({ query }),
    },
  })
  await mounted.get('input[type="search"]').setValue('lund')
  expect(mounted.emitted('update:query')).toEqual([['lund']])

  const read = mounted.findAll('button').find((button) => button.text().startsWith(texts.status.read))
  expect(read?.text()).toBe('Læst · 1.202')
  await read?.trigger('click')
  expect(mounted.emitted('update:status')).toEqual([['read']])
  expect(mounted.findAll('[aria-pressed="true"]').map((button) => button.text())).toEqual(['Læst · 1.202'])
})
