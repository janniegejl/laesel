// Looks at or breaks what copy.ts and account.ts ask the server. The other tests and the ordinary database
// library use another channel. Import this before anything from Firebase, which keeps the fetch it finds.
type Look = (url: string) => void | Promise<void>

const realFetch = globalThis.fetch
let look: Look | undefined

globalThis.fetch = async (...args) => {
  const [target] = args
  await look?.(target instanceof Request ? target.url : String(target))
  return realFetch(...args)
}

/** `newLook` runs before each request and gets its address. What it throws is a connection that is gone. */
export function watchRequests(newLook: Look) {
  look = newLook
}

export function stopWatching() {
  look = undefined
}

export const isSave = (url: string) => new URL(url).pathname.endsWith(':commit')
export const isSignInDeletion = (url: string) => new URL(url).pathname.endsWith('accounts:delete')

/** The connection is gone from the first request that `isLast` says yes to. */
export function loseConnectionAt(isLast: (url: string) => boolean) {
  let isGone = false
  watchRequests((url) => {
    isGone ||= isLast(url)
    if (isGone) throw new TypeError('fetch failed')
  })
}

/** Lets this many saves through, and then the connection is gone. */
export function loseConnectionAfter(saves: number) {
  let count = 0
  loseConnectionAt((url) => {
    if (isSave(url)) count += 1
    return count > saves
  })
}
