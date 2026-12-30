// Looks at or breaks what copy.ts and account.ts ask the server. The other tests and the ordinary database
// library use another channel. Import this before anything from Firebase, which keeps the fetch it finds.
type Look = (url: string) => void | Promise<void>

const realFetch = globalThis.fetch
let look: Look | undefined
let lookAfter: Look | undefined

globalThis.fetch = async (...args) => {
  const [target] = args
  const url = target instanceof Request ? target.url : String(target)
  await look?.(url)
  const answer = await realFetch(...args)
  await lookAfter?.(url)
  return answer
}

/** `newLook` runs before each request and gets its address. What it throws is a connection that is gone. */
export function watchRequests(newLook: Look) {
  look = newLook
}

export function stopWatching() {
  look = undefined
  lookAfter = undefined
}

const endsWith = (end: string) => (url: string) => new URL(url).pathname.endsWith(end)
/** A question for some documents by name. The first one of all is only whether there is a connection. */
export const isLookup = endsWith(':batchGet')
/** A question for a whole collection, or for some of it. */
export const isList = endsWith(':runQuery')
export const isSave = endsWith(':commit')
export const isSignInDeletion = endsWith('accounts:delete')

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

/** The server does what it is asked, but its answer is lost. `isGoneAfter`: and then the connection too. */
export function loseAnswer(isIt: (url: string) => boolean, { isGoneAfter = false } = {}) {
  let isLost = false
  watchRequests(() => {
    if (isLost && isGoneAfter) throw new TypeError('fetch failed')
  })
  lookAfter = (url) => {
    if (isLost || !isIt(url)) return
    isLost = true
    throw new TypeError('fetch failed')
  }
}

/** Holds the first save back until `release` is called. `caught` is done when there is one to hold. */
export function holdFirstSave(): { release: () => void; caught: Promise<void> } {
  let release: () => void = () => undefined
  const released = new Promise<void>((resolve) => {
    release = resolve
  })
  let isFirst = true
  const caught = new Promise<void>((resolve) => {
    watchRequests(async (url) => {
      if (!isSave(url) || !isFirst) return
      isFirst = false
      resolve()
      await released
    })
  })
  return { release, caught }
}
