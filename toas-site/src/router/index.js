import { createRouter, createWebHistory } from 'vue-router'
import HomePage from '../views/HomePage.vue'
import DownloadPage from '../views/DownloadPage.vue'
import ChangelogPage from '../views/ChangelogPage.vue'
import AboutPage from '../views/AboutPage.vue'
import TechPage from '../views/TechPage.vue'
import FaqPage from '../views/FaqPage.vue'

const SITE_ORIGIN = 'http://8.148.5.18'
const DEFAULT_TITLE = 'ToAS工具箱 · 官网'

// 页面元信息统一供导航栏和站内搜索读取，新增页面只需在路由 meta 中登记一次
const routes = [
  {
    path: '/',
    name: 'home',
    component: HomePage,
    meta: {
      title: 'ToAS工具箱 · 官网',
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
      title: '下载中心 - ToAS工具箱',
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
      title: '版本日志 - ToAS工具箱',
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
      title: '技术实现 - ToAS工具箱',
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
      title: '关于项目 - ToAS工具箱',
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
  {
    path: '/faq',
    name: 'faq',
    component: FaqPage,
    meta: {
      title: '常见问题 - ToAS工具箱',
      navLabel: '常见问题',
      navOrder: 4,
      inNav: true,
      search: {
        title: '常见问题',
        desc: '安装报错、杀毒误报、系统要求、下载校验、自动更新与数据隐私',
        badge: '帮助',
        order: 5,
        keywords: 'faq 常见问题 帮助 安装 失败 报错 杀毒 误报 defender 系统要求 windows 7 10 11 下载 校验 sha256 自动更新 数据目录 隐私 备份 反馈'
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

// 统一维护页面标题与 canonical 地址
router.afterEach((to) => {
  if (typeof document === 'undefined') return
  document.title = to.meta?.title || DEFAULT_TITLE
  const canonical = document.querySelector('link[rel="canonical"]')
  if (canonical) canonical.setAttribute('href', `${SITE_ORIGIN}${to.path || '/'}`)
})

export default router
