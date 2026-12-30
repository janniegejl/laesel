import { createApp, h } from 'vue'
import App from './App.vue'
import { useAuth } from './data/auth'
import { isFirebaseSetUp } from './data/firebase'
import { router } from './router'
import { notSetUp } from './texts/errors'
// Stops here when the app is started in an unknown mode.
import './data/environment'
import './design/fonts.css'
import './design/tokens.css'
import './design/base.css'

if (isFirebaseSetUp) {
  // Begins at once to find out whether someone is signed in from the last visit.
  useAuth()
  createApp(App).use(router).mount('#app')
} else {
  createApp(() => h('p', notSetUp)).mount('#app')
}
