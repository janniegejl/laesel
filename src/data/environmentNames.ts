// The four copies of the app. Shared by the app and by vite.config.ts, which checks the build mode.
const ENVIRONMENTS = ['development', 'e2e', 'qa', 'production'] as const

export type Environment = (typeof ENVIRONMENTS)[number]

export function toEnvironment(mode: string): Environment {
  const found = ENVIRONMENTS.find((name) => name === mode)
  if (!found) throw new Error(`Unknown Vite mode "${mode}". Use one of: ${ENVIRONMENTS.join(', ')}.`)
  return found
}
