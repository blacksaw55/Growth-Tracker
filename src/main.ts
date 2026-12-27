import { createPinia } from 'pinia'
import { createApp } from 'vue'
import App from './App.vue'
import { router } from './router'
import { usePwaStore } from './stores/pwa'
import './style.css'

const app = createApp(App).use(createPinia()).use(router)
// Before mounting: the browser may offer installation straight away.
usePwaStore().start(router)
app.mount('#app')
