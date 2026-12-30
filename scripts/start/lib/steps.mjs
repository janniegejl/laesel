// Runs the steps of the setup. What is done is read from GitHub each time and never remembered, so a script
// can be stopped anywhere and run again.
import { setTimeout as sleep } from 'node:timers/promises'
import { Stop } from '../../lib/github.mjs'

const TRIES = 4

async function isSeenDone(step, context, wait) {
  for (let attempt = 1; attempt <= TRIES; attempt += 1) {
    if (await step.isDone(context)) return true
    if (attempt < TRIES) await wait(attempt * 1000)
  }
  return false
}

/** Only reads. A step with `isUnseen` leaves nothing that can be read. */
export async function showSteps(steps, context) {
  const { say } = context.terminal
  for (const step of steps) {
    try {
      if (step.applies && !(await step.applies(context))) continue
      if (await step.isDone(context)) say(`✓ ${step.title}`)
      else say(`– ${step.title}: ${step.isUnseen ? 'kan ikke ses herfra' : 'mangler'}`)
    } catch (error) {
      if (!(error instanceof Stop)) throw error
      // Such as the locks, which GitHub does not show for a private repository.
      say(`– ${step.title}: kan ikke ses endnu`)
    }
  }
}

/** Does what is missing, one step at a time. @param {(ms: number) => Promise<unknown>} [wait] */
export async function runSteps(steps, context, wait = sleep) {
  const { say } = context.terminal
  for (const step of steps) {
    if (step.applies && !(await step.applies(context))) continue
    if (await step.isDone(context)) {
      say(`✓ ${step.title}`)
      continue
    }
    say(`\n→ ${step.title}`)
    await step.run(context)
    if (!(await isSeenDone(step, context, wait))) {
      throw new Stop(
        `"${step.title}" er ikke på plads endnu. Kør scriptet igen. Sker det igen, så følg trinnet i guiden.`,
      )
    }
    say(`✓ ${step.title}`)
  }
}

/** Whether `found` has everything in `wanted`. Lists must be the same. */
export function matches(found, wanted) {
  if (Array.isArray(wanted)) {
    return (
      Array.isArray(found) && found.length === wanted.length && wanted.every((item, at) => matches(found[at], item))
    )
  }
  if (wanted !== null && typeof wanted === 'object') {
    return Boolean(found) && Object.entries(wanted).every(([name, value]) => matches(found[name], value))
  }
  return found === wanted
}
