import { createRouter, createWebHashHistory } from 'vue-router'
import IOnlyView from '../components/IOnlyView.vue'
import HomePage from '../views/HomePage.vue'
import EventsPage from '../views/EventsPage.vue'
import EventDetailPage from '../views/EventDetailPage.vue'
import AIPage from '../views/AIPage.vue'
import HardwareToolsPage from '../views/HardwareToolsPage.vue'
import ServerPage from '../views/ServerPage.vue'
import P2PPage from '../views/P2PPage.vue'
import ToolsPage from '../views/ToolsPage.vue'
import NetworkPage from '../views/NetworkPage.vue'
import ProcessPage from '../views/ProcessPage.vue'
import DiskPage from '../views/DiskPage.vue'
import StartupPage from '../views/StartupPage.vue'
import SettingsPage from '../views/SettingsPage.vue'
import UpdatePage from '../views/UpdatePage.vue'
import MiniWidget from '../views/MiniWidget.vue'
import { serverSession, setServerConnected, shouldConfirmServerLeave } from '../utils/serverSession'
import { showDialog } from '../utils/dialog'

const routes = [
  { path: '/', redirect: '/ionly' },
  { path: '/ionly', name: 'ionly', component: IOnlyView },
  { path: '/home', name: 'home', component: HomePage },
  { path: '/cpu', redirect: (to) => ({ path: '/hardware', query: { ...to.query, tab: 'cpu' } }) },
  { path: '/build', redirect: (to) => ({ path: '/hardware', query: { ...to.query, tab: 'build' } }) },
  { path: '/events', name: 'events', component: EventsPage },
  { path: '/events/:id', name: 'eventDetail', component: EventDetailPage },
  { path: '/ai', name: 'ai', component: AIPage },
  { path: '/hardware', name: 'hardware', component: HardwareToolsPage },
  { path: '/server', name: 'server', component: ServerPage },
  { path: '/p2p', name: 'p2p', component: P2PPage },
  { path: '/tools', name: 'tools', component: ToolsPage },
  { path: '/network', name: 'network', component: NetworkPage },
  { path: '/process', name: 'process', component: ProcessPage },
  { path: '/disk', name: 'disk', component: DiskPage },
  { path: '/startup', name: 'startup', component: StartupPage },
  { path: '/settings', name: 'settings', component: SettingsPage },
  { path: '/update', name: 'update', component: UpdatePage },
  { path: '/mini', name: 'mini', component: MiniWidget },
  { path: '/:pathMatch(.*)*', redirect: '/ionly' }
]

const router = createRouter({
  // 打包后通过 file:// 加载，必须使用 hash 模式
  history: createWebHashHistory(),
  routes
})

// 服务器页面或 IOnly 正在连接时，离开前统一确认并断开
router.beforeEach(async (to, from) => {
  if (!serverSession.connected) return true
  if (from.name !== 'server' && from.name !== 'ionly') return true
  if (to.name === from.name) return true

  const needConfirm = await shouldConfirmServerLeave()
  if (needConfirm) {
    const confirmed = await showDialog({
      message: '离开此页面将断开服务器连接，是否确认？',
      confirmText: '离开',
      cancelText: '留下'
    })
    if (!confirmed) return false
  }

  try {
    await window.electronAPI?.sshDisconnect?.()
  } catch {
    // 断开失败时仍允许离开页面
  }
  setServerConnected(false)
  return true
})

export default router
