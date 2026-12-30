import { createRouter, createWebHistory } from 'vue-router'
import StartPage from './components/pages/StartPage.vue'

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', component: StartPage },
    { path: '/components', component: () => import('./components/pages/ComponentGallery.vue') },
  ],
})
