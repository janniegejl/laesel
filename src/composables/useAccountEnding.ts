import { shallowRef, type ShallowRef } from 'vue'

export interface AccountEnding {
  message: string
  /** The server has said that everything is gone. Otherwise the sign-in may still be there. */
  isCertain: boolean
}

/** How it went when an account was deleted, to be told on the page for signing in until someone does. */
const ending = shallowRef<AccountEnding | null>(null)

export const useAccountEnding = (): { ending: ShallowRef<AccountEnding | null> } => ({ ending })
