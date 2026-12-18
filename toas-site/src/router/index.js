import { createRouter, createWebHistory } from 'vue-router'
import HomePage from '../views/HomePage.vue'
import DownloadPage from '../views/DownloadPage.vue'
import ChangelogPage from '../views/ChangelogPage.vue'
import AboutPage from '../views/AboutPage.vue'
import TechPage from '../views/TechPage.vue'

const routes = [
  { path: '/', name: 'home', component: HomePage },
  { path: '/download', name: 'download', component: DownloadPage },
  { path: '/changelog', name: 'changelog', component: ChangelogPage },
  { path: '/tech', name: 'tech', component: TechPage },
  { path: '/about', name: 'about', component: AboutPage },
  { path: '/:pathMatch(.*)*', redirect: '/' }
]

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) return savedPosition
    if (to.hash) return { el: to.hash, behavior: 'smooth' }
    return { top: 0, behavior: 'instant' }
  }
})

export default router
