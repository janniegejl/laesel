// Which copy of the app is running, its version, and which features are switched on.
const ENVIRONMENTS = ['development', 'e2e', 'qa', 'production'] as const

export type Environment = (typeof ENVIRONMENTS)[number]

function toEnvironment(mode: string): Environment {
  const found = ENVIRONMENTS.find((name) => name === mode)
  if (!found) throw new Error(`Unknown Vite mode "${mode}". Use one of: ${ENVIRONMENTS.join(', ')}.`)
  return found
}

export const environment: Environment = toEnvironment(import.meta.env.MODE)

export const appVersion: string = import.meta.env.VITE_APP_VERSION || 'dev'

/** The switch for a feature that is being built: visible everywhere except to real users. */
export const UNFINISHED: readonly Environment[] = ['development', 'e2e', 'qa']

export function isOn(featureSwitch: readonly Environment[], where: Environment): boolean {
  return featureSwitch.includes(where)
}

// There are no switches yet. To add one, replace `never` with its name, for example
// 'importBooks', and give it an entry below: importBooks: UNFINISHED
export type FeatureName = never

const featureSwitches: Record<FeatureName, readonly Environment[]> = {}

export function isFeatureOn(name: FeatureName): boolean {
  return isOn(featureSwitches[name], environment)
}
