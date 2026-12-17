import { createApp } from 'vue'
import App from './App.vue'
import router from './router'
import { loadSiteData } from './data/site'
import './style.css'

loadSiteData()
createApp(App).use(router).mount('#app')
