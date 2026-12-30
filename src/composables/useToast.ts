// The message at the bottom of the page. There is one for the whole app: any page or organism can show it, and
// the layout of the page gives `message`, `messageId`, `canUndo`, `undo` and `hold` to AppToast.
import { computed, shallowRef, type ComputedRef } from 'vue'

type Action = () => void

export interface ToastOptions {
  /**
   * Takes back what was done. Gives the message a button, and runs at most once. Nobody waits for it here, so it
   * must handle its own errors, also those that come later from a promise.
   */
  undo?: Action
  /**
   * What was done can no longer be undone: the time is over, another message has taken the place, or clear() was
   * called. Runs exactly once, and never after undo. As with undo, it must handle its own errors.
   */
  whenGone?: Action
  /** How long the message stays: 6 seconds, unless something was deleted. Longer while it is held, see hold. */
  seconds?: number
}

/** For what has been deleted, where there should be time to think again. */
export const SECONDS_AFTER_DELETING = 15
const SECONDS = 6
/** The pointer or the keyboard can keep a message this long in all. What waits for whenGone must not wait for ever. */
const MOST_SECONDS_HELD = 60

interface Toast {
  id: number
  message: string
  undo: Action | undefined
  whenGone: Action | undefined
}

const current = shallowRef<Toast | null>(null)
const message = computed(() => current.value?.message ?? '')
const messageId = computed(() => current.value?.id ?? 0)
const canUndo = computed(() => current.value?.undo !== undefined)

let lastId = 0
let timer: ReturnType<typeof setTimeout> | undefined
/** In milliseconds: what is left of its own time and of the time it can be held, and when one of them began to run. */
let left = 0
let heldLeft = 0
let runningSince = 0
let isHeld = false

/** Takes the message away and stops its time. The caller decides what that means for what was done. */
function takeAway() {
  const toast = current.value
  clearTimeout(timer)
  current.value = null
  return toast
}

/** For when nobody is to see or undo it any more, such as before the user is signed out. */
function clear() {
  takeAway()?.whenGone?.()
}

/** Only one of the two times runs. The message goes when either is over. */
function run() {
  runningSince = Date.now()
  timer = setTimeout(clear, isHeld ? heldLeft : left)
}

/** Takes the place of the message before, which can then no longer be undone. */
function show(text: string, { undo, whenGone, seconds = SECONDS }: ToastOptions = {}) {
  const before = takeAway()
  lastId += 1
  current.value = { id: lastId, message: text, undo, whenGone }
  left = seconds * 1000
  heldLeft = MOST_SECONDS_HELD * 1000
  run()
  // Last, so a message that this shows is the newest.
  before?.whenGone?.()
}

/** Takes the message away first, so what is undone can show a new one. */
function undo() {
  takeAway()?.undo?.()
}

/** While it is held its own time stands still, for a minute at most. Afterwards the rest of it runs. */
function hold(value: boolean) {
  if (value === isHeld) return
  clearTimeout(timer)
  const passed = Date.now() - runningSince
  if (isHeld) heldLeft -= passed
  else left -= passed
  isHeld = value
  if (current.value) run()
}

export interface UseToast {
  show: (message: string, options?: ToastOptions) => void
  clear: () => void
  /** For the layout of the page only. */
  message: ComputedRef<string>
  /** Another number for each message, so the same words are read aloud when they are shown again. */
  messageId: ComputedRef<number>
  canUndo: ComputedRef<boolean>
  undo: () => void
  hold: (isHeld: boolean) => void
}

export const useToast = (): UseToast => ({ show, clear, message, messageId, canUndo, undo, hold })
