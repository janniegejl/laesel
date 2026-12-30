import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import AppToast from '../../src/components/molecules/AppToast.vue'
import { SECONDS_AFTER_DELETING, useToast } from '../../src/composables/useToast'

const toast = useToast()

/** As the layout of the page ties the two together. */
const Layout = defineComponent(
  () => () =>
    h(AppToast, {
      message: toast.message.value,
      canUndo: toast.canUndo.value,
      onUndo: toast.undo,
      onHold: toast.hold,
    }),
)
const showLayout = () => mount(Layout, { attachTo: document.body })
let layout: ReturnType<typeof showLayout>

async function wait(seconds: number) {
  vi.advanceTimersByTime(seconds * 1000)
  await nextTick()
}

beforeEach(() => {
  vi.useFakeTimers()
  layout = showLayout()
})
afterEach(() => {
  layout.unmount()
  vi.runAllTimers()
  vi.useRealTimers()
})

describe('the message', () => {
  it('goes by itself after 6 seconds, and later when something was deleted', async () => {
    toast.show('Bogen er opdateret.')
    await wait(5.9)
    expect(layout.text()).toBe('Bogen er opdateret.')
    await wait(0.1)
    expect(layout.text()).toBe('')

    toast.show('Bogen er slettet.', { seconds: SECONDS_AFTER_DELETING })
    await wait(14.9)
    expect(layout.text()).toBe('Bogen er slettet.')
    await wait(0.1)
    expect(layout.text()).toBe('')
  })

  it('takes the place of the one before, with its own time and its own undo', async () => {
    const undoFirst = vi.fn()
    const undoSecond = vi.fn()
    toast.show('Den første', { undo: undoFirst })
    await wait(5)
    toast.show('Den anden', { undo: undoSecond })
    // The time of the first one runs out here.
    await wait(5)
    expect(layout.text()).toContain('Den anden')

    await layout.get('button').trigger('click')
    expect(undoFirst).not.toHaveBeenCalled()
    expect(undoSecond).toHaveBeenCalledOnce()
  })

  it('has no button when nothing can be undone, also after one that could', async () => {
    toast.show('Bogen er slettet.', { undo: vi.fn() })
    toast.show('Kopien er gemt.')
    await nextTick()
    expect(layout.find('button').exists()).toBe(false)
  })

  it('is undone once, however fast it is clicked, and is then gone', async () => {
    const undo = vi.fn()
    toast.show('Bogen er slettet.', { undo })
    await nextTick()
    const button = layout.get('button').element
    button.click()
    button.click()
    await nextTick()
    expect(undo).toHaveBeenCalledOnce()
    expect(layout.text()).toBe('')
  })

  it('can be followed by a new one from what is undone', async () => {
    toast.show('Bogen er slettet.', { undo: () => toast.show('Bogen er tilbage.') })
    await nextTick()
    await layout.get('button').trigger('click')
    expect(layout.text()).toBe('Bogen er tilbage.')
  })

  it.each([
    ['is pointed at', 'pointerenter', 'pointerleave'],
    ['has the keyboard', 'focusin', 'focusout'],
  ])('stays while it %s, and then has the rest of its time', async (_, begin, end) => {
    toast.show('Bogen er slettet.', { undo: vi.fn() })
    await wait(4)
    const box = layout.get('.box')
    await box.trigger(begin)
    await wait(60)
    expect(layout.text()).toContain('Bogen er slettet.')
    await box.trigger(end)
    await wait(1.9)
    expect(layout.text()).toContain('Bogen er slettet.')
    await wait(0.1)
    expect(layout.text()).toBe('')
  })

  it('runs again after one that was undone with the pointer on it', async () => {
    toast.show('Bogen er slettet.', { undo: vi.fn() })
    await nextTick()
    await layout.get('.box').trigger('pointerenter')
    await layout.get('button').trigger('click')
    toast.show('Bogen er opdateret.')
    await wait(6)
    expect(layout.text()).toBe('')
  })

  it('is said in a place that screen readers know before it comes', async () => {
    const place = layout.get('[role="status"]').element
    toast.show('Bogen er opdateret.')
    await nextTick()
    expect(place.textContent).toBe('Bogen er opdateret.')
  })
})
