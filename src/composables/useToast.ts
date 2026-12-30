// The message at the bottom of the page. There is one for the whole app: any page or organism can show it, and
// the layout of the page gives `message`, `canUndo`, `undo` and `hold` to AppToast.
import { computed, shallowRef, type ComputedRef } from 'vue'

type Undo = () => unknown

export interface ToastOptions {
  /** Takes back what was done. Gives the message a button, and runs at most once. */
  undo?: Undo
  /** How long the message stays: 6 seconds, unless something was deleted. */
  seconds?: number
}

/** For what has been deleted, where there should be time to think again. */
export const SECONDS_AFTER_DELETING = 15
const SECONDS = 6

interface Toast {
  message: string
  undo: Undo | undefined
}

const current = shallowRef<Toast | null>(null)
const message = computed(() => current.value?.message ?? '')
const canUndo = computed(() => current.value?.undo !== undefined)

let timer: ReturnType<typeof setTimeout> | undefined
/** In milliseconds: what is left of the time, and when it last began to run. */
let left = 0
let runningSince = 0
let isHeld = false

function hide() {
  clearTimeout(timer)
  current.value = null
}

function run() {
  runningSince = Date.now()
  timer = setTimeout(hide, left)
}

/** Takes the place of the message before, which can then no longer be undone. */
function show(text: string, { undo, seconds = SECONDS }: ToastOptions = {}) {
  hide()
  current.value = { message: text, undo }
  left = seconds * 1000
  if (!isHeld) run()
}

/** Hides the message first, so what is undone can show a new one. */
function undo() {
  const takeBack = current.value?.undo
  hide()
  takeBack?.()
}

/** While it is held the time stands still. Afterwards the rest of it runs. */
function hold(value: boolean) {
  if (value === isHeld) return
  isHeld = value
  if (!current.value) return
  if (value) {
    clearTimeout(timer)
    left -= Date.now() - runningSince
  } else run()
}

export interface UseToast {
  show: (message: string, options?: ToastOptions) => void
  /** For the layout of the page only. */
  message: ComputedRef<string>
  canUndo: ComputedRef<boolean>
  undo: () => void
  hold: (isHeld: boolean) => void
}

export const useToast = (): UseToast => ({ show, message, canUndo, undo, hold })
