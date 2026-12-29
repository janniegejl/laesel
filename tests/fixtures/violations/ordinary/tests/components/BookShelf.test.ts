import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import BookShelf from '../../src/components/organisms/BookShelf.vue'
import { shelf } from '../../src/texts/shelf'

vi.mock('vue-router', () => ({ useRouter: () => ({ replace: vi.fn() }) }))

const book = { id: 'a', title: 'Emma', author: 'Jane Austen', format: 'paper' as const }

describe('BookShelf', () => {
  it('lets the reader try again when loading failed', async () => {
    const wrapper = mount(BookShelf, { props: { books: [], failed: true } })
    const button = wrapper.get('button')
    expect(button.text()).toBe(shelf.retry)
    await button.trigger('click')
    expect(wrapper.emitted('retry')).toHaveLength(1)
  })

  it('shows only the books that match', async () => {
    const wrapper = mount(BookShelf, { props: { books: [book, { ...book, id: 'b', title: 'Persuasion' }] } })
    await wrapper.get('input').setValue('emma')
    expect(wrapper.findAll('li')).toHaveLength(1)
  })
})
