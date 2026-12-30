import { createRouter, createWebHistory } from 'vue-router'
import StartPage from './components/pages/StartPage.vue'

export const router = createRouter({
  history: createWebHistory(),
  routes: [{ path: '/', component: StartPage }],
})

// The page with every component is for those who build the app. The build removes this for real users.
if (import.meta.env.MODE !== 'production') {
  router.addRoute({
    path: '/components',
    name: 'component-gallery',
    component: () => import('./components/pages/ComponentGallery.vue'),
  })
}
