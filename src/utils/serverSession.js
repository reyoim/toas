import { reactive } from 'vue'

// 全局 SSH 会话状态（主进程同一时间只维护一条连接）
export const serverSession = reactive({ connected: false })

export function setServerConnected(value) {
  serverSession.connected = Boolean(value)
}

// 离开服务器 / IOnly 页面时是否需要二次确认
export async function shouldConfirmServerLeave() {
  if (!serverSession.connected) return false
  try {
    const settings = await window.electronAPI?.getSettings?.()
    return settings ? settings.confirmLeaveServer !== false : true
  } catch {
    return true
  }
}
