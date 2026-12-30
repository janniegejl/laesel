import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import AppToast from '../../src/components/molecules/AppToast.vue'
import { SECONDS_AFTER_DELETING, useToast } from '../../src/composables/useToast'
import { bookshelf } from '../../src/texts/bookshelf'
import { get, has, messagesOn, toastOn } from './user'

const toast = useToast()
const [FIRST, SECOND, THIRD] = ['Den første', 'Den anden', 'Den tredje']

/** As the layout of the page ties the two together. */
const Layout = defineComponent(
  () => () =>
    h(AppToast, {
      message: toast.message.value,
      messageId: toast.messageId.value,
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

/** Happy DOM does not know who used the mouse, so the test says it. */
const usesKeyboard = (value: boolean) => {
  const matches = (element: HTMLElement, selector: string) => [...document.querySelectorAll(selector)].includes(element)
  vi.spyOn(HTMLElement.prototype, 'matches').mockImplementation(function (this: HTMLElement, selector) {
    return selector === ':focus-visible' ? value && document.activeElement === this : matches(this, selector)
  })
}

beforeEach(() => {
  vi.useFakeTimers()
  usesKeyboard(false)
  layout = showLayout()
})
afterEach(() => {
  layout.unmount()
  vi.runAllTimers()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const undoButton = () => get(layout, 'button', bookshelf.undo)

describe('the message', () => {
  it('goes by itself after 6 seconds, and later when something was deleted', async () => {
    toast.show(SECOND)
    await wait(5.9)
    expect(messagesOn(layout)).toEqual([SECOND])
    await wait(0.1)
    expect(messagesOn(layout)).toEqual([])

    toast.show(FIRST, { seconds: SECONDS_AFTER_DELETING })
    await wait(14.9)
    expect(messagesOn(layout)).toEqual([FIRST])
    await wait(0.1)
    expect(messagesOn(layout)).toEqual([])
  })

  it('takes the place of the one before, with its own time and its own undo', async () => {
    const undoFirst = vi.fn()
    const undoSecond = vi.fn()
    toast.show(FIRST, { undo: undoFirst })
    await wait(5)
    toast.show(SECOND, { undo: undoSecond })
    // The time of the first one runs out here.
    await wait(5)
    expect(messagesOn(layout)).toEqual([SECOND])

    await undoButton().trigger('click')
    expect(undoFirst).not.toHaveBeenCalled()
    expect(undoSecond).toHaveBeenCalledOnce()
  })

  it('has no button when nothing can be undone, also after one that could', async () => {
    toast.show(FIRST, { undo: vi.fn() })
    toast.show(SECOND)
    await nextTick()
    expect(has(layout, 'button', bookshelf.undo)).toBe(false)
  })

  it('is undone once, however fast it is clicked, and is then gone', async () => {
    const undo = vi.fn()
    toast.show(FIRST, { undo })
    await nextTick()
    const button = undoButton().element
    button.click()
    button.click()
    await nextTick()
    expect(undo).toHaveBeenCalledOnce()
    expect(messagesOn(layout)).toEqual([])
  })

  it('can be followed by a new one from what is undone', async () => {
    toast.show(FIRST, { undo: () => toast.show(SECOND) })
    await nextTick()
    await undoButton().trigger('click')
    expect(messagesOn(layout)).toEqual([SECOND])
  })

  it('stays while it is pointed at, and then has the rest of its time', async () => {
    toast.show(FIRST)
    await wait(4)
    await toastOn(layout).trigger('pointerenter')
    await wait(50)
    expect(messagesOn(layout)).toEqual([FIRST])
    await toastOn(layout).trigger('pointerleave')
    await wait(1.9)
    expect(messagesOn(layout)).toEqual([FIRST])
    await wait(0.1)
    expect(messagesOn(layout)).toEqual([])
  })

  it('runs again after one that was undone with the pointer on it', async () => {
    toast.show(FIRST, { undo: vi.fn() })
    await nextTick()
    await toastOn(layout).trigger('pointerenter')
    await undoButton().trigger('click')
    toast.show(SECOND)
    await wait(6)
    expect(messagesOn(layout)).toEqual([])
  })

  it('is said in a place that screen readers know before it comes', async () => {
    const place = layout.get('[role="status"]').element
    toast.show(SECOND)
    await nextTick()
    expect(place.textContent).toBe(SECOND)
  })

  it('is said again when the same is shown twice', async () => {
    toast.show(SECOND)
    await nextTick()
    const first = toastOn(layout).element.firstElementChild
    toast.show(SECOND)
    await nextTick()
    expect(toastOn(layout).element.firstElementChild).not.toBe(first)
  })
})

describe('the keyboard', () => {
  it('is put on the button when it had no place, and then the message stays until it leaves', async () => {
    usesKeyboard(true)
    toast.show(FIRST, { undo: vi.fn() })
    await nextTick()
    expect(document.activeElement).toBe(undoButton().element)
    await wait(50)
    expect(messagesOn(layout)).toEqual([FIRST])
    undoButton().element.blur()
    await nextTick()
    await wait(5.9)
    expect(messagesOn(layout)).toEqual([FIRST])
    await wait(0.1)
    expect(messagesOn(layout)).toEqual([])
  })

  it('does not keep the message for one who uses the mouse', async () => {
    toast.show(FIRST, { undo: vi.fn() })
    await nextTick()
    expect(document.activeElement).toBe(undoButton().element)
    await wait(6)
    expect(messagesOn(layout)).toEqual([])
  })

  it('stays where it is when it has a place', async () => {
    const field = document.body.appendChild(document.createElement('input'))
    field.focus()
    toast.show(FIRST, { undo: vi.fn() })
    await nextTick()
    expect(document.activeElement).toBe(field)
    field.remove()
  })

  it('does not go from the button of one message to that of the next, where Enter would undo the wrong thing', async () => {
    usesKeyboard(true)
    toast.show(FIRST, { undo: vi.fn() })
    await nextTick()
    const old = undoButton().element
    old.focus()
    toast.show(SECOND, { undo: vi.fn() })
    await nextTick()
    expect(undoButton().element).not.toBe(old)
    expect(document.activeElement).not.toBe(undoButton().element)
    // Still in the message, so the button is the next stop.
    expect(toastOn(layout).element.contains(document.activeElement)).toBe(true)
  })
})

describe('whenGone', () => {
  const whenGone = vi.fn()
  beforeEach(() => {
    whenGone.mockReset()
    toast.show(FIRST, { undo: vi.fn(), whenGone })
  })

  it('is called once when the time is over', async () => {
    await wait(5.9)
    expect(whenGone).not.toHaveBeenCalled()
    await wait(0.1)
    expect(whenGone).toHaveBeenCalledOnce()
    toast.clear()
    expect(whenGone).toHaveBeenCalledOnce()
  })

  it('is called once when another message takes the place', async () => {
    toast.show(SECOND)
    expect(whenGone).toHaveBeenCalledOnce()
    expect(toast.message.value).toBe(SECOND)
    await wait(60)
    expect(whenGone).toHaveBeenCalledOnce()
  })

  it('is called once when the message is cleared, which takes it away at once', async () => {
    toast.clear()
    toast.clear()
    await wait(60)
    expect(whenGone).toHaveBeenCalledOnce()
    expect(messagesOn(layout)).toEqual([])
  })

  it('is called once after a minute with the pointer on the message, which then goes', async () => {
    await nextTick()
    await toastOn(layout).trigger('pointerenter')
    await wait(59.9)
    expect(whenGone).not.toHaveBeenCalled()
    expect(messagesOn(layout)).toEqual([FIRST])
    await wait(0.1)
    expect(whenGone).toHaveBeenCalledOnce()
    expect(messagesOn(layout)).toEqual([])
  })

  it('is called once after a minute with the keyboard on the button', async () => {
    usesKeyboard(true)
    toast.show(FIRST, { undo: vi.fn(), whenGone })
    whenGone.mockClear()
    await nextTick()
    await wait(59.9)
    expect(whenGone).not.toHaveBeenCalled()
    await wait(0.1)
    expect(whenGone).toHaveBeenCalledOnce()
  })

  it('counts the minute over all the times the message is held, and gives the next one its own', async () => {
    toast.hold(true)
    await wait(40)
    toast.hold(false)
    await wait(3)
    toast.hold(true)
    await wait(19.9)
    expect(whenGone).not.toHaveBeenCalled()
    await wait(0.1)
    expect(whenGone).toHaveBeenCalledOnce()

    toast.show(SECOND)
    await wait(59.9)
    expect(toast.message.value).toBe(SECOND)
    toast.hold(false)
  })

  it('is never called after undo', async () => {
    toast.undo()
    toast.clear()
    toast.show(SECOND)
    await wait(60)
    expect(whenGone).not.toHaveBeenCalled()
  })

  it('can show a message of its own, and every message still ends once', async () => {
    const nextIsGone = vi.fn()
    whenGone.mockImplementation(() => toast.show(THIRD))
    toast.show(SECOND, { whenGone: nextIsGone })
    expect(toast.message.value).toBe(THIRD)
    await wait(60)
    expect(whenGone).toHaveBeenCalledOnce()
    expect(nextIsGone).toHaveBeenCalledOnce()
  })
})

describe('a message that comes back', () => {
  it('waits while another is shown, and is only gone when its own time is over', async () => {
    const whenGone = vi.fn()
    toast.show(FIRST, { undo: () => {}, whenGone, comesBack: true })
    await wait(3)
    toast.show(SECOND)
    await wait(5.9)
    expect(messagesOn(layout)).toEqual([SECOND])
    expect(whenGone).not.toHaveBeenCalled()
    await wait(0.1)
    expect(messagesOn(layout)).toEqual([FIRST])
    await wait(5.9)
    expect(whenGone).not.toHaveBeenCalled()
    await wait(0.1)
    expect(messagesOn(layout)).toEqual([])
    expect(whenGone).toHaveBeenCalledOnce()
  })

  it('is there again when the other one is undone, the newest first', async () => {
    const undone: string[] = []
    for (const name of ['A', 'B', 'C']) toast.show(name, { undo: () => undone.push(name), comesBack: true })
    toast.undo()
    toast.undo()
    toast.undo()
    await nextTick()
    expect(undone).toEqual(['C', 'B', 'A'])
    expect(messagesOn(layout)).toEqual([])
  })

  it('is gone too when all messages are cleared', () => {
    const gone: string[] = []
    toast.show('A', { whenGone: () => gone.push('A'), comesBack: true })
    toast.show('B', { whenGone: () => gone.push('B') })
    toast.clear()
    expect(toast.message.value).toBe('')
    expect(gone).toEqual(['B', 'A'])
  })
})

describe('a message that is no longer true', () => {
  it('is taken away while it shows, without a word to what waited for it', async () => {
    const whenGone = vi.fn()
    const withdraw = toast.show(FIRST, { whenGone })
    withdraw()
    await nextTick()
    expect(messagesOn(layout)).toEqual([])
    expect(whenGone).not.toHaveBeenCalled()
    // Too late changes nothing.
    toast.show(SECOND)
    withdraw()
    await nextTick()
    expect(messagesOn(layout)).toEqual([SECOND])
  })

  it('does not come back when it is withdrawn while it waits, or after it has come back', async () => {
    const withdraw = toast.show(FIRST, { comesBack: true })
    toast.show(SECOND)
    withdraw()
    await wait(6)
    expect(messagesOn(layout)).toEqual([])

    const withdrawLater = toast.show(FIRST, { comesBack: true })
    toast.show(SECOND)
    await wait(6)
    expect(messagesOn(layout)).toEqual([FIRST])
    withdrawLater()
    await nextTick()
    expect(messagesOn(layout)).toEqual([])
  })
})
