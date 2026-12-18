import { createRouter, createWebHistory } from 'vue-router'
import HomePage from '../views/HomePage.vue'
import DownloadPage from '../views/DownloadPage.vue'
import ChangelogPage from '../views/ChangelogPage.vue'
import AboutPage from '../views/AboutPage.vue'
import TechPage from '../views/TechPage.vue'

// 页面元信息统一供导航栏和站内搜索读取，新增页面只需在路由 meta 中登记一次
const routes = [
  {
    path: '/',
    name: 'home',
    component: HomePage,
    meta: {
      navLabel: '首页',
      navOrder: 0,
      inNav: true,
      search: {
        title: '首页',
        desc: '产品总览与功能预览',
        badge: '页面',
        order: 0,
        keywords: '首页 产品 总览 功能 预览 导航'
      }
    }
  },
  {
    path: '/download',
    name: 'download',
    component: DownloadPage,
    meta: {
      search: {
        title: '下载中心',
        desc: '获取最新 Windows 安装包',
        badge: '页面',
        order: 1,
        keywords: '下载 安装包 windows 版本 发布'
      }
    }
  },
  {
    path: '/changelog',
    name: 'changelog',
    component: ChangelogPage,
    meta: {
      navLabel: '版本日志',
      navOrder: 2,
      inNav: true,
      search: {
        title: '版本日志',
        desc: '查看全部版本更新记录',
        badge: '页面',
        order: 3,
        keywords: '版本 日志 更新 发布 历史 changelog'
      }
    }
  },
  {
    path: '/tech',
    name: 'tech',
    component: TechPage,
    meta: {
      navLabel: '技术实现',
      navOrder: 1,
      inNav: true,
      search: {
        title: '技术实现',
        desc: '各功能使用的技术与实现流程',
        badge: '页面',
        order: 2,
        keywords: '技术 实现 架构 流程 文档 二次开发'
      }
    }
  },
  {
    path: '/about',
    name: 'about',
    component: AboutPage,
    meta: {
      navLabel: '关于',
      navOrder: 3,
      inNav: true,
      search: {
        title: '关于项目',
        desc: '运行环境、技术栈与开源许可',
        badge: '页面',
        order: 4,
        keywords: '关于 项目 技术栈 环境 许可 开源'
      }
    }
  },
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
