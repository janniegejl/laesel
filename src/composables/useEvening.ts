import { ref, watch } from 'vue'
import { readStored, store } from '../data/browserStorage'
import { eveningOf, freshEvening, goBack, nextPrompt, readEvening, showPrompt, type Evening } from '../logic/prompts'

const KEY = 'sidespring-evening'
const REPEATS = 'sidespring-repeats'
const SOUND = 'sidespring-sound'

/** The questions of the evening, and her two choices, as she left them in this browser. */
export function useEvening(total: number) {
  const today = () => eveningOf(new Date())
  const evening = ref<Evening>(readEvening(readStored(KEY), today(), total))
  const isAvoidingRepeats = ref(readStored(REPEATS) !== '0')
  const isSoundOn = ref(readStored(SOUND) === '1')
  watch(evening, (now) => store(KEY, JSON.stringify(now)))
  watch(isAvoidingRepeats, (isOn) => store(REPEATS, isOn ? null : '0'))
  watch(isSoundOn, (isOn) => store(SOUND, isOn ? '1' : null))

  /** A tab that was open over night starts afresh at the first press. */
  const current = () => (evening.value.day === today() ? evening.value : freshEvening(today()))

  return {
    evening,
    isAvoidingRepeats,
    isSoundOn,
    next: () => {
      evening.value = nextPrompt(current(), total, isAvoidingRepeats.value, Math.random)
    },
    show: (index: number) => {
      evening.value = showPrompt(current(), index)
    },
    back: () => {
      evening.value = goBack(current())
    },
    restart: () => {
      evening.value = freshEvening(today())
    },
  }
}
