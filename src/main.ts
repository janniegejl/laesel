import { createApp } from 'vue'
import App from './App.vue'
import { router } from './router'
// Stops here when the app is started in an unknown mode.
import './data/environment'
import './design/fonts.css'
import './design/tokens.css'
import './design/base.css'

createApp(App).use(router).mount('#app')
