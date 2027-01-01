// Which copy of the app is running, its version, and which features are switched on.
import { toEnvironment, type Environment } from './environmentNames'
import { signInProvidersOf } from './firebaseConfig'

export type { Environment }

/**
 * For showing and for the switches below. Code that must not reach real users, such as the emulators,
 * has to stand in `if (import.meta.env.MODE !== 'production') { ... }` instead. The build replaces MODE
 * with its value and removes what can never run. With `environment` in the condition the code stays.
 */
export const environment: Environment = toEnvironment(import.meta.env.MODE)

/** Those that are switched on here. */
export const signInProviders = signInProvidersOf[environment]

export const appVersion = (import.meta.env.VITE_APP_VERSION as string | undefined) || 'dev'

/** The switch for a feature that is being built: visible everywhere except to real users. */
export const UNFINISHED: readonly Environment[] = ['development', 'e2e', 'qa']

/** The switch for one that she has said real users shall have. */
const RELEASED: readonly Environment[] = [...UNFINISHED, 'production']

export function isOn(featureSwitch: readonly Environment[], where: Environment): boolean {
  return featureSwitch.includes(where)
}

export type FeatureName = 'dogEars' | 'bookkeeping' | 'highFive' | 'sidespring'

const featureSwitches: Record<FeatureName, readonly Environment[]> = {
  dogEars: RELEASED,
  bookkeeping: RELEASED,
  highFive: UNFINISHED,
  sidespring: RELEASED,
}

export function isFeatureOn(name: FeatureName): boolean {
  return isOn(featureSwitches[name], environment)
}
