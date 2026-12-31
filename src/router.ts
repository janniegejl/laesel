import { nextTick, watch } from 'vue'
import { createRouter, createWebHistory } from 'vue-router'
import AccountSettings from './components/pages/AccountSettings.vue'
import BookClubPrompts from './components/pages/BookClubPrompts.vue'
import DogEars from './components/pages/DogEars.vue'
import FrontPage from './components/pages/FrontPage.vue'
import MyBookkeeping from './components/pages/MyBookkeeping.vue'
import MyBookshelf from './components/pages/MyBookshelf.vue'
import SignIn from './components/pages/SignIn.vue'
import { useAuth } from './data/auth'
import { isFeatureOn } from './data/environment'
import { ACCOUNT, BOOKKEEPING, DOG_EARS, HOME, redirectFor, SIDESPRING, SIGN_IN, WELCOME } from './logic/signInPath'

declare module 'vue-router' {
  interface RouteMeta {
    /** Can be seen without signing in. Every other page asks for it. */
    isPublic?: boolean
  }
}

export const router = createRouter({
  history: createWebHistory(),
  // No page is loaded on demand: a tab that was open since before a new release would ask for a file that is gone, and
  // she can be signed out without a connection. A rule in eslint/config.js keeps it so.
  routes: [
    { path: HOME, component: MyBookshelf },
    { path: SIGN_IN, name: 'sign-in', component: SignIn, meta: { isPublic: true } },
    { path: WELCOME, name: 'welcome', component: FrontPage, meta: { isPublic: true } },
    { path: ACCOUNT, component: AccountSettings },
    ...(isFeatureOn('bookkeeping') ? [{ path: BOOKKEEPING, component: MyBookkeeping }] : []),
    ...(isFeatureOn('dogEars') ? [{ path: DOG_EARS, component: DogEars }] : []),
    ...(isFeatureOn('sidespring') ? [{ path: SIDESPRING, component: BookClubPrompts }] : []),
    { path: '/:unknown(.*)*', redirect: HOME },
  ],
})

// The page with every component is for those who build the app. The build removes this for real users.
if (import.meta.env.MODE !== 'production') {
  router.addRoute({
    path: '/components',
    name: 'component-gallery',
    component: () => import('./components/pages/ComponentGallery.vue'),
    meta: { isPublic: true },
  })
}

/** Until it is known whether she is signed in from the last visit. */
async function whenKnown(): Promise<void> {
  const { ready } = useAuth()
  if (ready.value) return
  await new Promise<void>((done) => {
    watch(ready, () => done(), { once: true })
  })
}

router.beforeEach(async ({ fullPath, name, meta, query }, from) => {
  const isPublic = meta.isPublic ?? false
  // The front page is left when she is signed in, just as the sign-in page is.
  const isSignIn = name === 'sign-in' || name === 'welcome'
  // The page with every component works without the database.
  if (isPublic && !isSignIn) return true
  await whenKnown()
  const isSignedIn = useAuth().user.value !== null
  const instead = redirectFor(
    { fullPath, isSignIn, isPublic, next: query.next, isArrival: from.matched.length === 0 },
    isSignedIn,
  )
  return instead === null || { ...router.resolve(instead), replace: true }
})

/**
 * A new page starts at its top, and the keyboard goes on from its title: the link she followed is gone with the page it
 * stood on. Opening and closing the form changes only the address, and nothing moves.
 */
router.afterEach((to, from) => {
  const isFirst = from.matched.length === 0
  if (isFirst || to.path === from.path) return
  scrollTo({ top: 0 })
  void nextTick(() => document.getElementById('page-title')?.focus({ preventScroll: true }))
})
