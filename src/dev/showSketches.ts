// The page /sketches, and the page in each of its frames. Without sign-in and database.
import { createApp } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import '../design/fonts.css'
import '../design/tokens.css'
import '../design/base.css'
import SketchBoard from './SketchBoard.vue'
import SketchFrame from './SketchFrame.vue'

const id = new URLSearchParams(location.search).get('sketch')
// Links in the real components need a router, but lead nowhere here.
const router = createRouter({
  history: createMemoryHistory(),
  routes: [{ path: '/:any(.*)*', component: { render: () => null } }],
})
const load = () => import(/* @vite-ignore */ encodeURI(`/src/sketches/${id ?? ''}.vue`)) as Promise<{ default: object }>
createApp(id ? SketchFrame : SketchBoard, id ? { load } : {})
  .use(router)
  .mount('#app')
