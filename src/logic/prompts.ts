// The questions for the book club: which one is open, which have been used and which came before.

/** An evening goes on past midnight, until this hour. */
const MORNING = 5

export interface Evening {
  readonly day: string
  readonly used: readonly number[]
  /** Null before the first question. */
  readonly pick: number | null
  /** Those that were open before, the latest last. */
  readonly before: readonly number[]
}

export function eveningOf(now: Date): string {
  const shifted = new Date(now.getTime())
  shifted.setHours(shifted.getHours() - MORNING)
  return `${shifted.getFullYear()}-${shifted.getMonth() + 1}-${shifted.getDate()}`
}

export const freshEvening = (day: string): Evening => ({ day, used: [], pick: null, before: [] })

export function showPrompt(evening: Evening, index: number): Evening {
  if (index === evening.pick) return evening
  return {
    day: evening.day,
    used: evening.used.includes(index) ? evening.used : [...evening.used, index],
    pick: index,
    before: evening.pick === null ? evening.before : [...evening.before, evening.pick],
  }
}

export function goBack(evening: Evening): Evening {
  const pick = evening.before.at(-1)
  return pick === undefined ? evening : { ...evening, pick, before: evening.before.slice(0, -1) }
}

/** `random` gives a number from 0 up to, but not, 1. */
export function nextPrompt(evening: Evening, total: number, isAvoidingRepeats: boolean, random: () => number): Evening {
  const all = Array.from({ length: total }, (_, index) => index)
  const isAllUsed = evening.used.length >= total
  const from = isAvoidingRepeats && isAllUsed ? { ...evening, used: [] } : evening
  const choices = all.filter((index) => index !== from.pick && !(isAvoidingRepeats && from.used.includes(index)))
  const index = choices[Math.floor(random() * choices.length)]
  return index === undefined ? evening : showPrompt(from, index)
}

/** What was kept in the browser, or a new evening when it is from another day or cannot be used. */
export function readEvening(saved: string | null, day: string, total: number): Evening {
  const isPrompt = (value: unknown) => Number.isInteger(value) && Number(value) >= 0 && Number(value) < total
  try {
    const { day: savedDay, used, pick, before } = JSON.parse(saved ?? 'null') as Record<string, unknown>
    if (savedDay !== day || !Array.isArray(used) || !Array.isArray(before)) return freshEvening(day)
    const numbers: unknown[] = [used, before].flat()
    if (!numbers.every(isPrompt) || !(pick === null || isPrompt(pick))) return freshEvening(day)
    return { day, used: used as number[], pick: pick as number | null, before: before as number[] }
  } catch {
    return freshEvening(day)
  }
}
