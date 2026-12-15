import { createApp } from 'vue'
import App from './App.vue'
import router from './router'
import AppDialog from './components/Dialog.vue'
import './style.css'

const app = createApp(App)
app.component('AppDialog', AppDialog)
app.use(router)
app.mount('#app')

// 全局滚动条：仅在滚动时显示，停止滚动 800ms 后自动隐藏
let scrollTimer = null
document.addEventListener(
  'scroll',
  (event) => {
    const target = event.target
    if (!(target instanceof Element)) return
    target.classList.add('is-scrolling')
    if (scrollTimer) clearTimeout(scrollTimer)
    scrollTimer = setTimeout(() => {
      document.querySelectorAll('.is-scrolling').forEach((el) => el.classList.remove('is-scrolling'))
    }, 800)
  },
  true
)
