import { reactive } from 'vue'

// 全局自定义确认弹窗状态，替代原生 window.confirm
export const dialogState = reactive({
  visible: false,
  title: '提示',
  message: '',
  confirmText: '确定',
  cancelText: '取消',
  autoConfirm: false,
  autoAction: 'confirm',
  autoDelay: 3000
})

let resolver = null
let autoTimer = null

function clearAutoTimer() {
  if (autoTimer) {
    clearTimeout(autoTimer)
    autoTimer = null
  }
}

// options 可以是字符串或对象
export function showDialog(options = {}) {
  const config = typeof options === 'string' ? { message: options } : options || {}
  if (resolver) {
    // 上一个弹窗未关闭时先按取消处理，避免 Promise 悬挂
    resolver(false)
    resolver = null
  }
  clearAutoTimer()

  dialogState.title = config.title || '提示'
  dialogState.message = config.message || ''
  dialogState.confirmText = config.confirmText || '确定'
  dialogState.cancelText = config.cancelText || '取消'
  dialogState.autoConfirm = Boolean(config.autoConfirm)
  dialogState.autoAction = config.autoAction === 'cancel' ? 'cancel' : 'confirm'
  dialogState.autoDelay = Number(config.autoDelay) || 3000
  dialogState.visible = true

  return new Promise((resolve) => {
    resolver = resolve
    if (dialogState.autoConfirm) {
      autoTimer = setTimeout(() => {
        resolveDialog(dialogState.autoAction === 'cancel' ? false : true)
      }, Math.max(500, dialogState.autoDelay))
    }
  })
}

export function resolveDialog(value) {
  if (!dialogState.visible) return
  clearAutoTimer()
  dialogState.visible = false
  const done = resolver
  resolver = null
  if (done) done(Boolean(value))
}
