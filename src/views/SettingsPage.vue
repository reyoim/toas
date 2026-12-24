<script>
const STARTUP_PAGES = [
  { route: '/ionly', label: '首页' },
  { route: '/p2p', label: '远程' },
  { route: '/server', label: '服务器' },
  { route: '/events', label: '事件' },
  { route: '/ai', label: 'AI' }
]

const PAGE_HOTKEY_PAGES = [
  { route: '/ionly', label: '首页', desc: '打开首页与 IOnly 布局页面' },
  { route: '/events', label: '事件', desc: '打开事件与触发日志页面' },
  { route: '/ai', label: 'AI', desc: '打开 AI 对话助手页面' },
  { route: '/server', label: '服务器', desc: '打开服务器与 SSH 页面' },
  { route: '/hardware', label: '硬件与性能', desc: '打开硬件信息、电脑组装与性能测试页面' },
  { route: '/tools', label: '实用工具', desc: '打开实用工具页面' },
  { route: '/network', label: '网络工具', desc: '打开 Ping、端口、hosts 与本机 IP 工具页面' },
  { route: '/process', label: '进程管理', desc: '打开进程列表与资源占用排行页面' },
  { route: '/disk', label: '磁盘清理', desc: '打开临时文件清理与空间分析页面' },
  { route: '/startup', label: '启动与服务', desc: '打开启动项、系统服务与计划任务管理页面' },
  { route: '/settings', label: '设置', desc: '打开设置页面' }
]

export default {
  name: 'SettingsPage',
  props: {
    settings: { type: Object, required: true },
    message: { type: String, default: '' },
    moveFiles: { type: Boolean, default: true },
    info: { type: Object, default: null }
  },
  emits: [
    'update-setting',
    'update:move-files',
    'pick-data-dir',
    'reset-data-dir',
    'relaunch-admin',
    'pick-layout-dir',
    'reset-layout-dir',
    'backup-config',
    'restore-config',
    'show-about',
    'dismiss-message',
    'notify'
  ],
  data() {
    return {
      alerts: {
        enabled: false,
        cpuUsage: 90,
        cpuTemperature: 85,
        memoryUsage: 90,
        diskFreeGb: 5,
        duration: 10
      },
      hotkeyRecordingKey: '',
      hotkeyHint: '',
      startupPages: STARTUP_PAGES,
      pageHotkeyModalOpen: false,
      pageHotkeyList: PAGE_HOTKEY_PAGES,
      updateChecking: false,
      updateDownloading: false,
      updateDownloaded: false,
      updateResult: null,
      updateError: '',
      updateProgress: null,
      pendingUpdate: null,
      unsubscribeUpdateProgress: null,
      diagnosticsBusy: false,
      diagnosticsMessage: '',
      diagnosticsLogFile: '',
      diagnosticsLogSize: 0
    }
  },
  computed: {
    updatePercent() {
      return Math.min(100, Math.max(0, Number(this.updateProgress?.percent) || 0))
    },
    pageHotkeys() {
      return this.settings.pageHotkeys && typeof this.settings.pageHotkeys === 'object'
        ? this.settings.pageHotkeys
        : {}
    },
    pageHotkeyStatus() {
      return this.settings.pageHotkeyStatus && typeof this.settings.pageHotkeyStatus === 'object'
        ? this.settings.pageHotkeyStatus
        : {}
    },
    hasPageHotkeys() {
      return Object.values(this.pageHotkeys).some((value) => String(value || '').trim())
    }
  },
  watch: {
    'settings.monitorAlerts': {
      handler(value) {
        if (value && typeof value === 'object') this.alerts = { ...this.alerts, ...value }
      },
      deep: true,
      immediate: true
    }
  },
  mounted() {
    this.unsubscribeUpdateProgress = window.electronAPI?.onUpdateProgress?.((progress) => {
      if (!this.updateDownloading || !progress) return
      if (progress.phase === 'start' || progress.phase === 'downloading') {
        this.updateProgress = {
          received: Number(progress.received) || 0,
          total: Number(progress.total) || 0,
          percent: Number(progress.percent) || 0
        }
      }
    })
    this.loadUpdateState()
    this.loadDiagnosticsInfo()
  },
  beforeUnmount() {
    this.stopHotkeyRecord()
    window.removeEventListener('keydown', this.onModalKeydown, true)
    try {
      this.unsubscribeUpdateProgress?.()
    } catch {
      // 忽略
    }
    this.unsubscribeUpdateProgress = null
  },
  methods: {
    async loadDiagnosticsInfo() {
      try {
        const result = await window.electronAPI?.getDiagnosticsInfo?.()
        if (result?.ok) {
          this.diagnosticsLogFile = result.logFile || ''
          this.diagnosticsLogSize = Number(result.logSize) || 0
        }
      } catch {
        // 忽略读取日志信息失败
      }
    },
    formatSmallBytes(value) {
      const num = Number(value) || 0
      if (num >= 1024 * 1024) return `${(num / 1024 / 1024).toFixed(2)} MB`
      if (num >= 1024) return `${(num / 1024).toFixed(1)} KB`
      return `${num} B`
    },
    async exportDiagnostics() {
      if (this.diagnosticsBusy) return
      const api = window.electronAPI
      if (!api?.exportDiagnostics) {
        this.diagnosticsMessage = '当前环境不支持导出诊断包'
        return
      }
      this.diagnosticsBusy = true
      this.diagnosticsMessage = ''
      try {
        const result = await api.exportDiagnostics()
        if (!result || result.canceled) return
        if (!result.ok) {
          this.diagnosticsMessage = result.error || '导出诊断包失败'
          return
        }
        this.diagnosticsMessage = `诊断包已导出到 ${result.path}（${this.formatSmallBytes(result.size)}）`
        await this.loadDiagnosticsInfo()
      } catch (error) {
        this.diagnosticsMessage = `导出诊断包失败：${error?.message || error || '未知错误'}`
      } finally {
        this.diagnosticsBusy = false
      }
    },
    async loadUpdateState() {
      try {
        const result = await window.electronAPI?.getUpdateState?.()
        if (result?.ok && result.pending) this.pendingUpdate = result.pending
      } catch {
        // 忽略
      }
    },
    async checkUpdate() {
      if (this.updateChecking || this.updateDownloading) return
      const api = window.electronAPI
      if (!api?.checkUpdate) {
        this.updateError = '当前环境不支持检查更新'
        return
      }
      this.updateChecking = true
      this.updateError = ''
      try {
        const result = await api.checkUpdate()
        if (!result?.ok) throw new Error(result?.error || '检查更新失败')
        this.updateResult = result
        this.updateDownloaded = Boolean(result.downloaded || result.pending)
        this.updateProgress = null
        if (result.pending) this.pendingUpdate = result.pending
        if (!result.hasUpdate) {
          this.pendingUpdate = null
          this.updateDownloaded = false
          this.$emit('notify', '当前已是最新版本')
        }
      } catch (error) {
        this.updateResult = null
        this.updateError = error?.message || '检查更新失败'
      } finally {
        this.updateChecking = false
      }
    },
    async downloadUpdate() {
      if (this.updateDownloading) return
      const api = window.electronAPI
      if (!api?.downloadUpdate) {
        this.updateError = '当前环境不支持下载更新'
        return
      }
      this.updateDownloading = true
      this.updateError = ''
      this.updateProgress = { received: 0, total: 0, percent: 0 }
      try {
        const result = await api.downloadUpdate()
        if (!result?.ok) throw new Error(result?.error || '下载更新失败')
        this.pendingUpdate = {
          version: result.version,
          fileName: result.fileName,
          installerPath: result.installerPath,
          size: result.size,
          sha256: result.sha256
        }
        this.updateDownloaded = true
        this.updateProgress = {
          received: Number(result.size) || 0,
          total: Number(result.size) || 0,
          percent: 100
        }
        this.$emit('notify', '更新包下载完成，可立即重启并更新')
      } catch (error) {
        this.updateError = error?.message || '下载更新失败'
      } finally {
        this.updateDownloading = false
      }
    },
    async restartAndUpdate() {
      this.updateError = ''
      if (this.$router) {
        try {
          await this.$router.push({ name: 'update', query: { auto: '1', from: 'settings' } })
          return
        } catch {
          // 路由失败时回退到直接安装
        }
      }
      const api = window.electronAPI
      if (!api?.installUpdate) {
        this.updateError = '当前环境不支持自动安装更新'
        return
      }
      try {
        const result = await api.installUpdate()
        if (!result?.ok) throw new Error(result?.error || '无法启动更新安装程序')
      } catch (error) {
        this.updateError = error?.message || '无法启动更新安装程序'
      }
    },
    dismissUpdatePrompt() {
      this.updateResult = null
    },
    formatBytes(bytes) {
      const value = Number(bytes) || 0
      if (value <= 0) return '0 B'
      const units = ['B', 'KB', 'MB', 'GB']
      let size = value
      let index = 0
      while (size >= 1024 && index < units.length - 1) {
        size /= 1024
        index += 1
      }
      return `${size >= 100 || index === 0 ? Math.round(size) : size.toFixed(1)} ${units[index]}`
    },
    updateTypeLabel(type) {
      if (type === 'feat') return '新增'
      if (type === 'fix') return '修复'
      if (type === 'improve') return '优化'
      return '更新'
    },
    toggle(key, value) {
      this.$emit('update-setting', key, !value)
    },
    changeDefaultPage(event) {
      const value = String(event.target.value || '/ionly')
      this.$emit('update-setting', 'defaultPage', value)
    },
    emitAlerts(next) {
      this.alerts = next
      this.$emit('update-setting', 'monitorAlerts', next)
    },
    toggleAlerts() {
      this.emitAlerts({ ...this.alerts, enabled: !this.alerts.enabled })
    },
    updateAlertNumber(key, event) {
      const value = Number(event.target.value)
      if (!Number.isFinite(value)) {
        event.target.value = String(this.alerts[key] ?? '')
        return
      }
      const min = key === 'duration' ? 1 : 0
      this.emitAlerts({ ...this.alerts, [key]: Math.max(min, value) })
    },
    formatHotkey(value) {
      const raw = String(value || '').trim()
      if (!raw) return ''
      return raw
        .split('+')
        .filter(Boolean)
        .map((part) => {
          if (part === 'CommandOrControl' || part === 'Control' || part === 'CmdOrCtrl') return 'Ctrl'
          if (part === 'Super') return 'Win'
          if (part === 'Plus') return '+'
          return part
        })
        .join(' + ')
    },
    startHotkeyRecord(key) {
      if (this.hotkeyRecordingKey === key) {
        this.stopHotkeyRecord()
        return
      }
      if (!this.hotkeyRecordingKey) {
        window.addEventListener('keydown', this.onHotkeyKeydown, true)
        window.electronAPI?.suspendGlobalShortcuts?.(true)
      }
      this.hotkeyRecordingKey = key
      this.hotkeyHint = ''
    },
    stopHotkeyRecord() {
      if (!this.hotkeyRecordingKey) return
      this.hotkeyRecordingKey = ''
      this.hotkeyHint = ''
      window.removeEventListener('keydown', this.onHotkeyKeydown, true)
      window.electronAPI?.suspendGlobalShortcuts?.(false)
    },
    handleHotkeyBlur(key) {
      if (this.hotkeyRecordingKey === key) this.stopHotkeyRecord()
    },
    normalizeHotkeyKey(event) {
      const key = String(event.key || '')
      const code = String(event.code || '')
      if (/^F([1-9]|1[0-9]|2[0-4])$/.test(code)) return code
      if (/^Key[A-Z]$/.test(code)) return code.slice(3)
      if (/^Digit[0-9]$/.test(code)) return code.slice(5)
      const special = {
        ' ': 'Space',
        Space: 'Space',
        Spacebar: 'Space',
        Enter: 'Enter',
        Tab: 'Tab',
        Backspace: 'Backspace',
        Delete: 'Delete',
        Insert: 'Insert',
        Home: 'Home',
        End: 'End',
        PageUp: 'PageUp',
        PageDown: 'PageDown',
        ArrowUp: 'Up',
        ArrowDown: 'Down',
        ArrowLeft: 'Left',
        ArrowRight: 'Right',
        '+': 'Plus',
        PrintScreen: 'PrintScreen',
        Minus: '-',
        Equal: '=',
        BracketLeft: '[',
        BracketRight: ']',
        Backslash: '\\',
        Semicolon: ';',
        Quote: "'",
        Comma: ',',
        Period: '.',
        Slash: '/',
        Backquote: '`'
      }
      if (special[code]) return special[code]
      if (special[key]) return special[key]
      if (key && key.length === 1) return key.toUpperCase()
      return ''
    },
    onHotkeyKeydown(event) {
      if (!this.hotkeyRecordingKey) return
      event.preventDefault()
      event.stopPropagation()
      if (event.repeat) return
      const key = String(event.key || '')
      if (['Control', 'Shift', 'Alt', 'Meta', 'AltGraph'].includes(key)) return
      if (key === 'Escape') {
        this.stopHotkeyRecord()
        return
      }
      const modifiers = []
      if (event.ctrlKey || event.metaKey) modifiers.push('CommandOrControl')
      if (event.altKey) modifiers.push('Alt')
      if (event.shiftKey) modifiers.push('Shift')
      const mainKey = this.normalizeHotkeyKey(event)
      if (!mainKey) return
      const isFunctionKey = /^F([1-9]|1[0-9]|2[0-4])$/.test(mainKey)
      if (!modifiers.length && !isFunctionKey) {
        this.hotkeyHint = '请同时按下 Ctrl、Alt 或 Shift 等修饰键'
        return
      }
      const accelerator = [...modifiers, mainKey].join('+')
      const recordKey = this.hotkeyRecordingKey
      this.hotkeyRecordingKey = ''
      this.hotkeyHint = ''
      window.removeEventListener('keydown', this.onHotkeyKeydown, true)
      window.electronAPI?.suspendGlobalShortcuts?.(false)
      this.commitHotkey(recordKey, accelerator)
    },
    commitHotkey(recordKey, accelerator) {
      if (recordKey.startsWith('page:')) {
        const route = recordKey.slice(5)
        this.$emit('update-setting', 'pageHotkeys', {
          ...this.pageHotkeys,
          [route]: accelerator
        })
        return
      }
      this.$emit('update-setting', recordKey, accelerator)
    },
    openPageHotkeyModal() {
      this.stopHotkeyRecord()
      this.pageHotkeyModalOpen = true
      window.addEventListener('keydown', this.onModalKeydown, true)
    },
    closePageHotkeyModal() {
      this.stopHotkeyRecord()
      this.pageHotkeyModalOpen = false
      window.removeEventListener('keydown', this.onModalKeydown, true)
    },
    onModalKeydown(event) {
      if (event.key !== 'Escape' || this.hotkeyRecordingKey) return
      event.preventDefault()
      event.stopPropagation()
      this.closePageHotkeyModal()
    },
    clearPageHotkey(route) {
      if (this.hotkeyRecordingKey === `page:${route}`) this.stopHotkeyRecord()
      const next = { ...this.pageHotkeys }
      delete next[route]
      this.$emit('update-setting', 'pageHotkeys', next)
    },
    clearAllPageHotkeys() {
      if (this.hotkeyRecordingKey.startsWith('page:')) this.stopHotkeyRecord()
      this.$emit('update-setting', 'pageHotkeys', {})
    },
    resetScreenshotHotkeys() {
      this.$emit('update-setting', 'screenshotRegionHotkey', 'CommandOrControl+Alt+A', {
        screenshotCopyHotkey: 'CommandOrControl+Alt+S',
        screenshotPinHotkey: 'CommandOrControl+Alt+P'
      })
    }
  }
}
</script>

<template>
  <div class="page">

    <transition name="toast-fade">
      <div v-if="message" class="app-top-toast" role="status" aria-live="polite">
        <span class="app-top-toast-dot" aria-hidden="true"></span>
        <span class="app-top-toast-text">{{ message }}</span>
        <button class="app-top-toast-close" type="button" @click="$emit('dismiss-message')">关闭</button>
      </div>
    </transition>

    <section class="card setting-card">
      <div class="card-header"><span class="card-title">基本设置</span></div>
      <div class="card-body setting-body">
        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-name">开机自动启动</div>
            <div class="setting-desc">登录 Windows 后自动启动 ToAS工具箱</div>
          </div>
          <button class="switch" :class="{ on: settings.autoStart }" type="button" @click="toggle('autoStart', settings.autoStart)"></button>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-name">默认打开页面</div>
            <div class="setting-desc">启动 ToAS工具箱 后默认进入的页面，重启后生效</div>
          </div>
          <select class="input default-page-select" :value="settings.defaultPage || '/ionly'" @change="changeDefaultPage">
            <option v-for="page in startupPages" :key="page.route" :value="page.route">{{ page.label }}</option>
          </select>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-name">开机自启时自动最小化到托盘</div>
            <div class="setting-desc">仅在 Windows 开机自动启动时隐藏主窗口到系统托盘，手动正常启动不会隐藏；需要开启上面的“开机自动启动”</div>
          </div>
          <button
            class="switch"
            :class="{ on: settings.autoStartMinimized }"
            type="button"
            @click="toggle('autoStartMinimized', settings.autoStartMinimized)"
          ></button>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-name">开机自动进入全屏 Information Only 模式</div>
            <div class="setting-desc">启动后直接进入首页 IOnly 全屏预览，按 Esc 退出全屏</div>
          </div>
          <button
            class="switch"
            :class="{ on: settings.autoFullscreenIOnly }"
            type="button"
            @click="toggle('autoFullscreenIOnly', settings.autoFullscreenIOnly)"
          ></button>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-name">全屏时自动隐藏鼠标</div>
            <div class="setting-desc">全屏预览时 8 秒无鼠标操作将隐藏光标，移动鼠标后恢复显示</div>
          </div>
          <button
            class="switch"
            :class="{ on: settings.hideCursorFullscreen }"
            type="button"
            @click="toggle('hideCursorFullscreen', settings.hideCursorFullscreen)"
          ></button>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-name">硬件加速</div>
            <div class="setting-desc">
              使用 GPU 加速界面与远程画布渲染，提升高分屏和高帧率画面的流畅度；老平台核显如出现白屏或闪烁请关闭。重启工具箱后生效
            </div>
          </div>
          <button
            class="switch"
            :class="{ on: settings.hardwareAcceleration }"
            type="button"
            @click="toggle('hardwareAcceleration', settings.hardwareAcceleration)"
          ></button>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-name">请求管理员权限</div>
            <div class="setting-desc">
              开启后双击程序或快捷方式会自动弹出 UAC 请求管理员权限
              <span v-if="settings.isAdmin" class="badge success">当前已是管理员</span>
            </div>
          </div>
          <div class="row">
            <button class="switch" :class="{ on: settings.requireAdmin }" type="button" @click="toggle('requireAdmin', settings.requireAdmin)"></button>
            <button
              class="btn sm"
              type="button"
              :disabled="settings.isAdmin"
              @click="$emit('relaunch-admin')"
            >
              {{ settings.isAdmin ? '已获得权限' : '以管理员重启' }}
            </button>
          </div>
        </div>
      </div>
    </section>

    <section class="card setting-card">
      <div class="card-header"><span class="card-title">连接配置</span></div>
      <div class="card-body setting-body">
        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-name">自动连接服务器</div>
            <div class="setting-desc">进入服务器页面时自动连接已保存的默认服务器</div>
          </div>
          <button
            class="switch"
            :class="{ on: settings.autoConnectServer }"
            type="button"
            @click="toggle('autoConnectServer', settings.autoConnectServer)"
          ></button>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-name">SSH 连接保活</div>
            <div class="setting-desc">开启后服务器连接每 15 秒发送保活探测，减少闲置断开（单台服务器可在编辑中单独关闭）</div>
          </div>
          <button
            class="switch"
            :class="{ on: settings.sshKeepAlive }"
            type="button"
            @click="toggle('sshKeepAlive', settings.sshKeepAlive)"
          ></button>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-name">离开页面时确认</div>
            <div class="setting-desc">服务器处于连接状态时，离开服务器或 IOnly 页面需要二次确认</div>
          </div>
          <button
            class="switch"
            :class="{ on: settings.confirmLeaveServer }"
            type="button"
            @click="toggle('confirmLeaveServer', settings.confirmLeaveServer)"
          ></button>
        </div>
      </div>
    </section>

    <section class="card setting-card">
      <div class="card-header"><span class="card-title">桌面效率</span></div>
      <div class="card-body setting-body">
        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-name">全局命令面板快捷键</div>
            <div class="setting-desc">
              在任何窗口按下快捷键即可呼出命令面板，搜索页面、工具、事件与快捷动作
              <span v-if="settings.commandPanelEnabled && settings.hotkeyRegistered" class="badge success">已生效</span>
              <span v-else-if="settings.commandPanelEnabled && settings.hotkeyError" class="badge danger">{{ settings.hotkeyError }}</span>
            </div>
          </div>
          <button
            class="switch"
            :class="{ on: settings.commandPanelEnabled }"
            type="button"
            @click="toggle('commandPanelEnabled', settings.commandPanelEnabled)"
          ></button>
        </div>

        <div v-if="settings.commandPanelEnabled" class="setting-row column">
          <div class="setting-info">
            <div class="setting-name">快捷键组合</div>
            <div class="setting-desc">
              点击输入框后直接按下键盘组合键即可自动识别，按 Esc 取消
              <span v-if="hotkeyRecordingKey === 'commandPanelHotkey'" class="hotkey-hint" :class="{ error: hotkeyHint }">
                {{ hotkeyHint || '请按下组合键…' }}
              </span>
            </div>
          </div>
          <div class="path-row">
            <input
              class="input mono hotkey-input"
              :class="{ recording: hotkeyRecordingKey === 'commandPanelHotkey' }"
              :value="hotkeyRecordingKey === 'commandPanelHotkey' ? '请按下组合键…' : formatHotkey(settings.commandPanelHotkey || 'CommandOrControl+Shift+Space')"
              readonly
              placeholder="点击后按下组合键"
              @click="startHotkeyRecord('commandPanelHotkey')"
              @blur="handleHotkeyBlur('commandPanelHotkey')"
            />
            <button class="btn sm" type="button" @click="openPageHotkeyModal">详细配置</button>
          </div>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-name">关闭窗口时最小化到托盘</div>
            <div class="setting-desc">关闭主窗口后程序继续在系统托盘运行，可从托盘菜单重新打开或退出</div>
          </div>
          <button
            class="switch"
            :class="{ on: settings.closeToTray }"
            type="button"
            @click="toggle('closeToTray', settings.closeToTray)"
          ></button>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-name">桌面迷你悬浮窗</div>
            <div class="setting-desc">在桌面显示置顶的小悬浮窗，实时展示 CPU、内存、温度与网速，并提供快捷按钮</div>
          </div>
          <button
            class="switch"
            :class="{ on: settings.miniWidgetOpen }"
            type="button"
            @click="toggle('miniWidgetOpen', settings.miniWidgetOpen)"
          ></button>
        </div>
      </div>
    </section>

    <section class="card setting-card">
      <div class="card-header"><span class="card-title">截图设置</span></div>
      <div class="card-body setting-body">
        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-name">启用全局截图快捷键</div>
            <div class="setting-desc">开启后可在任何窗口按下快捷键启动区域截图、一键截图并复制或一键贴图</div>
          </div>
          <button
            class="switch"
            :class="{ on: settings.screenshotHotkeysEnabled !== false }"
            type="button"
            @click="toggle('screenshotHotkeysEnabled', settings.screenshotHotkeysEnabled !== false)"
          ></button>
        </div>

        <div v-if="settings.screenshotHotkeysEnabled !== false" class="setting-row column">
          <div class="setting-info">
            <div class="setting-name">区域截图快捷键</div>
            <div class="setting-desc">
              点击输入框后直接按下键盘组合键即可自动识别，按 Esc 取消
              <span v-if="settings.screenshotRegionHotkeyRegistered" class="badge success">已生效</span>
              <span v-else class="badge danger">未生效，可能被其他程序占用</span>
              <span v-if="hotkeyRecordingKey === 'screenshotRegionHotkey'" class="hotkey-hint" :class="{ error: hotkeyHint }">
                {{ hotkeyHint || '请按下组合键…' }}
              </span>
            </div>
          </div>
          <div class="path-row">
            <input
              class="input mono hotkey-input"
              :class="{ recording: hotkeyRecordingKey === 'screenshotRegionHotkey' }"
              :value="hotkeyRecordingKey === 'screenshotRegionHotkey' ? '请按下组合键…' : formatHotkey(settings.screenshotRegionHotkey || 'CommandOrControl+Alt+A')"
              readonly
              placeholder="点击后按下组合键"
              @click="startHotkeyRecord('screenshotRegionHotkey')"
              @blur="handleHotkeyBlur('screenshotRegionHotkey')"
            />
          </div>
        </div>

        <div v-if="settings.screenshotHotkeysEnabled !== false" class="setting-row column">
          <div class="setting-info">
            <div class="setting-name">一键截图并复制快捷键</div>
            <div class="setting-desc">
              框选区域后自动复制到剪贴板；点击输入框后直接按下键盘组合键即可自动识别
              <span v-if="settings.screenshotCopyHotkeyRegistered" class="badge success">已生效</span>
              <span v-else class="badge danger">未生效，可能被其他程序占用</span>
              <span v-if="hotkeyRecordingKey === 'screenshotCopyHotkey'" class="hotkey-hint" :class="{ error: hotkeyHint }">
                {{ hotkeyHint || '请按下组合键…' }}
              </span>
            </div>
          </div>
          <div class="path-row">
            <input
              class="input mono hotkey-input"
              :class="{ recording: hotkeyRecordingKey === 'screenshotCopyHotkey' }"
              :value="hotkeyRecordingKey === 'screenshotCopyHotkey' ? '请按下组合键…' : formatHotkey(settings.screenshotCopyHotkey || 'CommandOrControl+Alt+S')"
              readonly
              placeholder="点击后按下组合键"
              @click="startHotkeyRecord('screenshotCopyHotkey')"
              @blur="handleHotkeyBlur('screenshotCopyHotkey')"
            />
          </div>
        </div>

        <div v-if="settings.screenshotHotkeysEnabled !== false" class="setting-row column">
          <div class="setting-info">
            <div class="setting-name">一键贴图快捷键</div>
            <div class="setting-desc">
              框选区域后自动贴图到桌面；点击输入框后直接按下键盘组合键即可自动识别
              <span v-if="settings.screenshotPinHotkeyRegistered" class="badge success">已生效</span>
              <span v-else class="badge danger">未生效，可能被其他程序占用</span>
              <span v-if="hotkeyRecordingKey === 'screenshotPinHotkey'" class="hotkey-hint" :class="{ error: hotkeyHint }">
                {{ hotkeyHint || '请按下组合键…' }}
              </span>
            </div>
          </div>
          <div class="path-row">
            <input
              class="input mono hotkey-input"
              :class="{ recording: hotkeyRecordingKey === 'screenshotPinHotkey' }"
              :value="hotkeyRecordingKey === 'screenshotPinHotkey' ? '请按下组合键…' : formatHotkey(settings.screenshotPinHotkey || 'CommandOrControl+Alt+P')"
              readonly
              placeholder="点击后按下组合键"
              @click="startHotkeyRecord('screenshotPinHotkey')"
              @blur="handleHotkeyBlur('screenshotPinHotkey')"
            />
          </div>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-name">贴图双击关闭</div>
            <div class="setting-desc">开启后双击桌面上的贴图即可关闭；关闭后可通过贴图工具条或 Esc 关闭</div>
          </div>
          <button
            class="switch"
            :class="{ on: settings.screenshotPinDoubleClickClose !== false }"
            type="button"
            @click="toggle('screenshotPinDoubleClickClose', settings.screenshotPinDoubleClickClose !== false)"
          ></button>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-name">恢复默认截图快捷键</div>
            <div class="setting-desc">恢复为区域截图 Ctrl+Alt+A、一键截图并复制 Ctrl+Alt+S、一键贴图 Ctrl+Alt+P</div>
          </div>
          <button class="btn sm" type="button" @click="resetScreenshotHotkeys">恢复默认</button>
        </div>
      </div>
    </section>

    <section class="card setting-card">
      <div class="card-header"><span class="card-title">本地 HTTP 接口</span></div>
      <div class="card-body setting-body">
        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-name">启用本地 HTTP 接口</div>
            <div class="setting-desc">
              开启后可在本机访问 http://127.0.0.1:18790 的 /time、/device、/service、/screen 等接口获取系统状态与屏幕截图，仅监听本机回环地址
              <span v-if="settings.localApiEnabled && settings.apiRunning" class="badge success">运行中</span>
              <span v-else-if="settings.localApiEnabled" class="badge danger">启动失败，端口可能被占用</span>
              <span v-else class="badge">已关闭</span>
            </div>
          </div>
          <button
            class="switch"
            :class="{ on: settings.localApiEnabled }"
            type="button"
            @click="toggle('localApiEnabled', settings.localApiEnabled)"
          ></button>
        </div>
      </div>
    </section>

    <section class="card setting-card">
      <div class="card-header"><span class="card-title">阈值告警</span></div>
      <div class="card-body setting-body">
        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-name">监控阈值告警</div>
            <div class="setting-desc">开启后，指标持续超过阈值指定秒数会发送系统通知并在页面显示提示</div>
          </div>
          <button class="switch" :class="{ on: alerts.enabled }" type="button" @click="toggleAlerts"></button>
        </div>

        <div class="alert-grid">
          <label class="alert-field">
            <span class="label">CPU 使用率超过（%）</span>
            <input class="input" type="number" min="0" max="100" step="1" :value="alerts.cpuUsage" @change="updateAlertNumber('cpuUsage', $event)" />
          </label>
          <label class="alert-field">
            <span class="label">内存使用率超过（%）</span>
            <input class="input" type="number" min="0" max="100" step="1" :value="alerts.memoryUsage" @change="updateAlertNumber('memoryUsage', $event)" />
          </label>
          <label class="alert-field">
            <span class="label">CPU 温度超过（℃）</span>
            <input class="input" type="number" min="0" max="120" step="1" :value="alerts.cpuTemperature" @change="updateAlertNumber('cpuTemperature', $event)" />
          </label>
          <label class="alert-field">
            <span class="label">磁盘剩余低于（GB）</span>
            <input class="input" type="number" min="0" step="0.5" :value="alerts.diskFreeGb" @change="updateAlertNumber('diskFreeGb', $event)" />
          </label>
          <label class="alert-field">
            <span class="label">持续超过（秒）</span>
            <input class="input" type="number" min="1" max="3600" step="1" :value="alerts.duration" @change="updateAlertNumber('duration', $event)" />
          </label>
        </div>
      </div>
    </section>

    <section class="card setting-card">
      <div class="card-header"><span class="card-title">数据与布局</span></div>
      <div class="card-body setting-body">
        <div class="setting-row column">
          <div class="setting-info">
            <div class="setting-name">数据目录</div>
            <div class="setting-desc">事件、日志与监控数据的 .ryiod 文件保存位置</div>
          </div>
          <div class="path-row">
            <input class="input mono" :value="settings.dataDir || settings.defaultDataDir" readonly />
            <button class="btn" type="button" @click="$emit('pick-data-dir')">选择目录</button>
            <button class="btn" type="button" @click="$emit('reset-data-dir')">恢复默认</button>
          </div>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-name">切换时移动旧文件</div>
            <div class="setting-desc">关闭时仅复制，保留原目录中的历史数据</div>
          </div>
          <button
            class="switch"
            :class="{ on: moveFiles }"
            type="button"
            @click="$emit('update:move-files', !moveFiles)"
          ></button>
        </div>

        <div class="setting-row column">
          <div class="setting-info">
            <div class="setting-name">IOnly 布局目录</div>
            <div class="setting-desc">布局以 .iolyt 文件保存，可在不同设备间共享</div>
          </div>
          <div class="path-row">
            <input class="input mono" :value="settings.layoutDir || settings.defaultLayoutDir" readonly />
            <button class="btn" type="button" @click="$emit('pick-layout-dir')">选择目录</button>
            <button class="btn" type="button" @click="$emit('reset-layout-dir')">恢复默认</button>
          </div>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-name">配置一键备份与恢复</div>
            <div class="setting-desc">将数据目录中的 .ryiod 配置与 .iolyt 布局打包为单个备份文件，恢复时覆盖当前配置</div>
          </div>
          <div class="row">
            <button class="btn" type="button" @click="$emit('backup-config')">备份配置</button>
            <button class="btn" type="button" @click="$emit('restore-config')">恢复配置</button>
          </div>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-name">导出诊断包</div>
            <div class="setting-desc">
              本地仅保留错误级日志（{{ diagnosticsLogFile || 'userData/logs/error.log' }}，当前 {{ formatSmallBytes(diagnosticsLogSize) }}）。
              导出内容包含错误日志、脱敏后的设置、系统信息与数据文件清单，便于排查问题。
            </div>
            <div v-if="diagnosticsMessage" class="muted small diagnostics-message">{{ diagnosticsMessage }}</div>
          </div>
          <button class="btn" type="button" :disabled="diagnosticsBusy" @click="exportDiagnostics">
            {{ diagnosticsBusy ? '导出中…' : '导出诊断包' }}
          </button>
        </div>
      </div>
    </section>

    <section class="card setting-card">
      <div class="card-header">
        <span class="card-title">软件更新</span>
        <span class="badge" :class="{ success: pendingUpdate }">当前 v{{ info?.appVersion || '1.2.7b' }}</span>
      </div>
      <div class="card-body setting-body">
        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-name">检查并安装新版本</div>
            <div class="setting-desc">从官网检查最新版本，确认后下载安装包并校验 SHA256，通过可视化更新页面完成安装</div>
          </div>
          <button class="btn" type="button" :disabled="updateChecking || updateDownloading" @click="checkUpdate">
            {{ updateChecking ? '检查中…' : '检查更新' }}
          </button>
        </div>

        <div v-if="pendingUpdate && !updateResult" class="update-panel">
          <div class="update-head">
            <div class="update-head-main">
              <b>已下载 v{{ pendingUpdate.version }} 更新包</b>
              <span>{{ pendingUpdate.fileName || '安装包已就绪' }}</span>
            </div>
            <span class="badge success">待安装</span>
          </div>
          <p class="update-summary">更新包已下载并校验完成，点击后将进入更新进度页面并自动完成安装；下次打开工具箱时也会自动进入更新页面。</p>
          <div class="update-actions">
            <button class="btn primary" type="button" @click="restartAndUpdate">立即重启并更新</button>
          </div>
        </div>

        <div v-if="updateError" class="update-panel update-error-panel" role="alert">
          <span class="update-error">{{ updateError }}</span>
        </div>

        <div v-if="updateResult" class="update-panel">
          <template v-if="!updateResult.hasUpdate">
            <div class="update-head">
              <div class="update-head-main">
                <b>当前已是最新版本</b>
                <span>当前 {{ updateResult.currentVersion }} · 官网最新 {{ updateResult.latestVersion }}</span>
              </div>
              <span class="badge success">最新</span>
            </div>
          </template>
          <template v-else>
            <div class="update-head">
              <div class="update-head-main">
                <b>发现新版本 {{ updateResult.latestVersion }}</b>
                <span>{{ updateResult.versionTitle }} · {{ updateResult.releaseDate }} · {{ updateResult.status }}</span>
              </div>
              <span class="badge" :class="{ success: updateDownloaded }">
                {{ updateDownloading ? '下载中' : updateDownloaded ? '已下载' : '可更新' }}
              </span>
            </div>
            <p class="update-summary">{{ updateResult.summary }}</p>
            <ul v-if="updateResult.items && updateResult.items.length" class="update-notes">
              <li v-for="(item, idx) in updateResult.items.slice(0, 5)" :key="idx">
                <span class="update-type" :class="item.type">{{ updateTypeLabel(item.type) }}</span>
                <span>{{ item.text }}</span>
              </li>
            </ul>

            <div v-if="updateDownloading" class="update-progress">
              <div class="update-progress-head">
                <span>正在从官网下载安装包…</span>
                <b>{{ updatePercent }}%</b>
              </div>
              <div class="update-progress-track">
                <i :style="{ width: updatePercent + '%' }"></i>
              </div>
              <div class="update-progress-meta">
                <span>{{ formatBytes(updateProgress?.received || 0) }} / {{ formatBytes(updateProgress?.total || 0) }}</span>
                <span>{{ updateResult.fileSize }}</span>
              </div>
            </div>
            <div v-else-if="updateDownloaded" class="update-ready">
              <div class="update-ready-text">
                <span class="badge success">下载完成</span>
                <span>安装包已校验通过，可进入更新进度页面自动安装 {{ updateResult.latestVersion }}</span>
              </div>
              <div class="update-actions">
                <button class="btn primary" type="button" @click="restartAndUpdate">立即重启并更新</button>
                <button class="btn" type="button" @click="dismissUpdatePrompt">稍后</button>
              </div>
            </div>
            <div v-else class="update-actions">
              <button class="btn primary" type="button" @click="downloadUpdate">确认更新并下载</button>
              <span class="muted small">{{ updateResult.fileSize }} · 下载完成后自动校验 SHA256</span>
            </div>
          </template>
        </div>
      </div>
    </section>

    <section class="card setting-card">
      <div class="card-header"><span class="card-title">帮助与关于</span></div>
      <div class="card-body help-body">
        <ul class="help-list">
          <li>标题栏「编辑 / 取消」用于显示或隐藏 IOnly 布局编辑栏，F11 切换全屏，Esc 仅退出全屏。</li>
          <li>IOnly 卡片右上角可切换内容，编辑状态下修改布局后点击「保存」写入 .iolyt 文件。</li>
          <li>事件支持多步骤动作，触发日志按事件分开保存，可在事件详情页查看。</li>
          <li>服务器命令支持 ↑↓ 切换历史，Ctrl+C 可中断远端命令；可开启多标签、密钥登录与端口转发。</li>
          <li>按 Ctrl+K 或全局快捷键呼出命令面板，快速跳转到页面、工具、事件或快捷动作。</li>
          <li>命令面板快捷键右侧的「详细配置」可为每个页面单独设置全局快捷键，默认全部为空。</li>
          <li>截图支持区域框选、贴图、一键复制、一键贴图与文字提取，贴图后双击即可关闭，快捷键可在「截图设置」中修改。</li>
          <li>全局设置保存在数据目录的 settings.ryiod 中，覆盖安装不会丢失。</li>
          <li>本地仅保留错误级日志，遇到问题可在「数据与布局」中导出诊断包。</li>
        </ul>

        <div class="about-row">
          <div class="muted small">
            ToAS工具箱 v{{ info?.appVersion || '1.2.7b' }} · Electron {{ info?.electron || '—' }} · Chromium {{ info?.chrome || '—' }}
          </div>
          <button class="btn" type="button" @click="$emit('show-about')">关于</button>
        </div>
      </div>
    </section>
  </div>

  <Teleport to="body">
    <div v-if="pageHotkeyModalOpen" class="hotkey-modal-mask">
      <div class="hotkey-modal" role="dialog" aria-modal="true" aria-label="页面快捷键配置">
        <div class="hotkey-modal-head">
          <div>
            <div class="hotkey-modal-title">页面快捷键配置</div>
            <div class="hotkey-modal-desc">为每个页面设置独立的全局快捷键，按下后直接打开对应页面；默认留空表示不启用。</div>
          </div>
          <button class="btn sm" type="button" @click="closePageHotkeyModal">关闭</button>
        </div>
        <div class="hotkey-modal-list">
          <div v-for="page in pageHotkeyList" :key="page.route" class="hotkey-page-row">
            <div class="hotkey-page-info">
              <div class="hotkey-page-name">{{ page.label }}</div>
              <div class="hotkey-page-desc">{{ page.desc }}</div>
            </div>
            <div class="hotkey-page-action">
              <input
                class="input mono hotkey-input"
                :class="{ recording: hotkeyRecordingKey === 'page:' + page.route }"
                :value="hotkeyRecordingKey === 'page:' + page.route ? '请按下组合键…' : formatHotkey(pageHotkeys[page.route] || '')"
                readonly
                placeholder="未设置，点击后按下组合键"
                @click="startHotkeyRecord('page:' + page.route)"
                @blur="handleHotkeyBlur('page:' + page.route)"
              />
              <button
                class="btn sm"
                type="button"
                :disabled="!pageHotkeys[page.route]"
                @click="clearPageHotkey(page.route)"
              >
                清除
              </button>
              <span
                v-if="pageHotkeys[page.route]"
                class="badge"
                :class="pageHotkeyStatus[page.route] ? 'success' : 'danger'"
              >
                {{ pageHotkeyStatus[page.route] ? '已生效' : '未生效' }}
              </span>
            </div>
          </div>
        </div>
        <div class="hotkey-modal-foot">
          <span
            v-if="hotkeyRecordingKey.startsWith('page:')"
            class="hotkey-hint"
            :class="{ error: hotkeyHint }"
          >
            {{ hotkeyHint || '请按下组合键，按 Esc 取消录制' }}
          </span>
          <span v-else class="hotkey-modal-tip">点击输入框后直接按下键盘组合键即可自动识别，按 Esc 取消；默认全部为空。</span>
          <button class="btn sm" type="button" :disabled="!hasPageHotkeys" @click="clearAllPageHotkeys">清空全部</button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.setting-message {
  margin-bottom: 0;
}

.setting-card {
  margin-bottom: 16px;
}

.setting-body {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.setting-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  padding: 13px 10px;
  margin: 0 -10px;
  border-radius: 10px;
  border-bottom: 1px dashed var(--border);
  transition: background 220ms ease;
}

.setting-row:hover {
  background: var(--panel-soft);
}

.setting-row:last-child {
  border-bottom: none;
}

.setting-row.column {
  flex-direction: column;
  align-items: stretch;
  gap: 8px;
}

.setting-info {
  min-width: 0;
}

.setting-name {
  font-size: 13px;
  font-weight: 500;
}

.setting-desc {
  margin-top: 3px;
  font-size: 12px;
  color: var(--text-2);
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.path-row {
  display: flex;
  gap: 8px;
}

.alert-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 12px;
  padding: 12px 10px 4px;
  margin: 0 -10px;
}

.alert-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.alert-field .label {
  font-size: 12px;
  color: var(--text-2);
}

.path-row .input {
  flex: 1;
  font-size: 12px;
  color: var(--text-2);
  background: var(--panel-soft);
}

.default-page-select {
  width: 190px;
  flex: none;
  font-size: 12.5px;
}

.hotkey-input {
  cursor: pointer;
}

.hotkey-input.recording {
  border-color: var(--primary);
  color: var(--primary);
  box-shadow: 0 0 0 2px rgba(47, 111, 237, 0.12);
}

.hotkey-hint {
  color: var(--primary);
}

.hotkey-hint.error {
  color: var(--danger);
}

.hotkey-modal-mask {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgba(15, 23, 42, 0.42);
  backdrop-filter: blur(4px);
}

.hotkey-modal {
  width: min(860px, 100%);
  max-height: min(82vh, 720px);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border-radius: 14px;
  background: #fff;
  box-shadow: 0 24px 70px rgba(15, 23, 42, 0.28);
}

.hotkey-modal-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 18px 20px 14px;
  border-bottom: 1px solid var(--border);
}

.hotkey-modal-title {
  font-size: 15px;
  font-weight: 600;
}

.hotkey-modal-desc {
  margin-top: 4px;
  font-size: 12px;
  color: var(--text-2);
  line-height: 1.6;
}

.hotkey-modal-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 8px 20px;
}

.hotkey-page-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  padding: 11px 0;
  border-bottom: 1px dashed var(--border);
}

.hotkey-page-row:last-child {
  border-bottom: none;
}

.hotkey-page-info {
  min-width: 0;
}

.hotkey-page-name {
  font-size: 13px;
  font-weight: 500;
}

.hotkey-page-desc {
  margin-top: 3px;
  font-size: 12px;
  color: var(--text-2);
}

.hotkey-page-action {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: none;
}

.hotkey-page-action .input {
  width: 220px;
  font-size: 12px;
  color: var(--text-2);
  background: var(--panel-soft);
  text-align: center;
}

.hotkey-page-action .badge {
  min-width: 46px;
  justify-content: center;
}

.hotkey-page-action .btn:disabled {
  opacity: 0.45;
  cursor: default;
}

.hotkey-modal-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 20px;
  border-top: 1px solid var(--border);
  background: var(--panel-soft);
}

.hotkey-modal-tip {
  font-size: 12px;
  color: var(--text-2);
}

@media (max-width: 720px) {
  .hotkey-page-row {
    flex-direction: column;
    align-items: stretch;
    gap: 8px;
  }

  .hotkey-page-action .input {
    flex: 1;
    width: auto;
  }
}

.help-list {
  margin: 0;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 9px;
  font-size: 13px;
  color: var(--text-2);
  line-height: 1.65;
}

.help-list li::marker {
  color: var(--primary);
}

.about-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px solid var(--border);
}

.small {
  font-size: 12px;
}

.diagnostics-message {
  margin-top: 5px;
  color: var(--primary);
  line-height: 1.55;
  word-break: break-all;
}

/* 软件更新 */
.update-panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 4px 10px 10px;
  padding: 14px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--panel-soft);
}

.update-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.update-head-main {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.update-head-main b {
  font-size: 13px;
  color: var(--text);
}

.update-head-main span {
  font-size: 12px;
  color: var(--text-2);
  line-height: 1.5;
}

.update-summary {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.65;
  color: var(--text-2);
}

.update-notes {
  display: flex;
  flex-direction: column;
  gap: 7px;
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 12px;
  line-height: 1.55;
  color: var(--text-2);
}

.update-notes li {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.update-type {
  flex: none;
  margin-top: 1px;
  padding: 1px 6px;
  border-radius: 4px;
  background: rgba(47, 111, 237, 0.1);
  color: var(--primary);
  font-size: 10.5px;
}

.update-type.fix {
  background: rgba(220, 38, 38, 0.1);
  color: #dc2626;
}

.update-type.improve {
  background: rgba(5, 150, 105, 0.1);
  color: #059669;
}

.update-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.update-error-panel {
  border-color: rgba(220, 38, 38, 0.25);
  background: rgba(220, 38, 38, 0.06);
}

.update-error {
  font-size: 12.5px;
  line-height: 1.6;
  color: #dc2626;
}

.update-progress {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.update-progress-head,
.update-progress-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.update-progress-head {
  font-size: 12px;
  color: var(--text-2);
}

.update-progress-head b {
  color: var(--text);
  font-variant-numeric: tabular-nums;
}

.update-progress-track {
  height: 6px;
  border-radius: 999px;
  background: var(--border);
  overflow: hidden;
}

.update-progress-track i {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: var(--primary);
  transition: width 180ms linear;
}

.update-progress-meta {
  font-size: 11.5px;
  color: var(--text-2);
  font-variant-numeric: tabular-nums;
}

.update-ready {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.update-ready-text {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--text-2);
}
</style>
