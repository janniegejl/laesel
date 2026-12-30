import { watch, type Ref } from 'vue'

const MARK = 'laesel-signed-out'
/** Signing out loads the page again at once. A mark that is older is from a page that was not. */
const MS_FOR_LOADING = 10_000
/** Then she gets the ordinary page for signing in. */
const MS_TO_WAIT = 5000

/**
 * Signs the practice user in, so `npm run dev` opens on the shelf. Not when she has just signed out: then she sees the page
 * for signing in, until she loads the page again.
 */
export async function signInToPractice(given: {
  user: Readonly<Ref<unknown>>
  ready: Readonly<Ref<boolean>>
  signIn: () => Promise<void>
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
}): Promise<void> {
  const { user, ready, signIn, storage } = given
  watch(
    user,
    (now, before) => {
      if (before && !now) storage.setItem(MARK, String(Date.now()))
    },
    { flush: 'sync' },
  )
  const signedOutAt = Number(storage.getItem(MARK) ?? 0)
  storage.removeItem(MARK)
  if (Date.now() - signedOutAt < MS_FOR_LOADING) return

  const work = async () => {
    if (!ready.value) {
      await new Promise<void>((done) => {
        watch(ready, () => done(), { once: true })
      })
    }
    if (!user.value) await signIn()
  }
  const tooLate = new Promise<void>((done) => {
    setTimeout(done, MS_TO_WAIT)
  })
  // The practice user can have been deleted while trying that out. It is back at the next `npm run dev`.
  await Promise.race([work().catch(console.warn), tooLate])
}
