// Runs steps at the same time without using more than a fixed share of the machine.

/**
 * Each step is { name, weight, needs, after }. A step starts when the steps in `needs` are done, and
 * those in `after` that are here at all, and there is room for its weight. `work(step, results)` must not throw. Returns a Map by name.
 */
export async function schedule(steps, limit, work) {
  const results = new Map()
  const waiting = [...steps]
  const running = new Map()
  let used = 0

  const isHere = (name) => steps.some((step) => step.name === name)
  const isReady = ({ needs = [], after = [] }) => [...needs, ...after.filter(isHere)].every((name) => results.has(name))
  const weightOf = (step) => Math.min(step.weight ?? 1, limit)
  const start = (step) => {
    waiting.splice(waiting.indexOf(step), 1)
    used += weightOf(step)
    const done = Promise.resolve(work(step, results)).then((result) => {
      used -= weightOf(step)
      results.set(step.name, result)
      running.delete(step.name)
    })
    running.set(step.name, done)
  }

  while (waiting.length > 0 || running.size > 0) {
    const startable = waiting.find((step) => isReady(step) && used + weightOf(step) <= limit)
    if (startable) start(startable)
    else if (running.size > 0) await Promise.race(running.values())
    else throw new Error(`Trin venter på noget, der aldrig kommer: ${waiting.map((step) => step.name).join(', ')}`)
  }
  return results
}
