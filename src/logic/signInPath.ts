// Which page she comes to: the sign-in page when a page asks for it, and back to the page she wanted afterwards.
export const HOME = '/'
export const SIGN_IN = '/sign-in'
/** The front page, for someone who is not signed in. */
export const WELCOME = '/welcome'
export const ACCOUNT = '/account'
export const DOG_EARS = '/dog-ears'
export const BOOKKEEPING = '/bookkeeping'
export const SIDESPRING = '/sidespring'

/** Only for reading an address with. No page is ever loaded from it. */
const HERE = 'https://app.invalid'

/**
 * The address of a page in the app, or the shelf when it is anything else. It stands in the address of the sign-in
 * page, where anyone can write a link to a page that only looks like ours.
 */
export function ownPath(address: unknown): string {
  if (typeof address !== 'string' || !address.startsWith('/')) return HOME
  const url = URL.canParse(address, HERE) ? new URL(address, HERE) : null
  // Two slashes at the start would lead to another site. They can also come from "/.//".
  if (url?.origin !== HERE || url.pathname.startsWith('//')) return HOME
  return `${url.pathname}${url.search}${url.hash}`
}

export interface Destination {
  /** With what comes after the path. */
  fullPath: string
  isSignIn: boolean
  /** Can be seen without signing in. */
  isPublic: boolean
  /** The page she wanted, from the address of the sign-in page. */
  next: unknown
  /** She comes from outside, not from a page in the app, where she may just have signed out. */
  isArrival?: boolean
}

/** Where to go instead, or null when she may see the page. */
export function redirectFor(
  { fullPath, isSignIn, isPublic, next, isArrival }: Destination,
  isSignedIn: boolean,
): string | null {
  if (isSignIn) return isSignedIn ? ownPath(next) : null
  if (isSignedIn || isPublic) return null
  if (fullPath === HOME) return isArrival ? WELCOME : SIGN_IN
  return `${SIGN_IN}?${new URLSearchParams({ next: fullPath }).toString()}`
}
