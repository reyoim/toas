<script>
import TitleBar from './components/TitleBar.vue'
import HardwareInfoModal from './components/HardwareInfoModal.vue'
import EventFormModal from './components/EventFormModal.vue'
import DayEventsModal from './components/DayEventsModal.vue'
import SmtpModal from './components/SmtpModal.vue'
import AboutModal from './components/AboutModal.vue'
import CommandPaletteModal from './components/CommandPaletteModal.vue'
import P2PAccessModal from './components/P2PAccessModal.vue'
import { formatBytes, formatDuration, formatFrequencyMhz, formatTemperature, pad } from './utils/format'
import { eventOccursOnDate, getEventActions } from './utils/events'
import { normalizeAction } from './utils/action'
import { dialogState, resolveDialog, showDialog } from './utils/dialog'
import { APP_MENUS, PAGE_BY_ACTION, PAGE_BY_ROUTE } from './utils/navigation'

const PANEL_MODES = [
  { value: 'system', label: '系统信息' },
  { value: 'hardware', label: '硬件状态' },
  { value: 'clock', label: '当前时间' },
  { value: 'calendar', label: '日历' },
  { value: 'events', label: '事件' },
  { value: 'logs', label: '事件日志' },
  { value: 'server', label: '服务器' },
  { value: 'usage', label: '使用率' },
  { value: 'memory', label: '内存' },
  { value: 'disk', label: '磁盘' },
  { value: 'network', label: '网络' },
  { value: 'uptime', label: '运行时间' },
  { value: 'todayEvents', label: '今日事件' },
  { value: 'host', label: '主机信息' },
  { value: 'gpu', label: '显卡状态' },
  { value: 'nextEvent', label: '下一事件' },
  { value: 'version', label: '版本信息' },
  { value: 'cpuFrequency', label: 'CPU 频率' },
  { value: 'cpuTemperature', label: 'CPU 温度' },
  { value: 'gpuFrequency', label: 'GPU 频率' },
  { value: 'gpuTemperature', label: 'GPU 温度' },
  { value: 'cpu', label: 'CPU 与温度' },
  { value: 'netSpeed', label: '实时网速' },
  { value: 'processes', label: '进程占用' },
  { value: 'battery', label: '电池状态' },
  { value: 'history', label: '历史趋势' },
  { value: 'commands', label: '快捷命令' },
  { value: 'empty', label: '空白' }
]

// 同尺寸卡片共享可切换的内容模式
const COMPACT_MODES = ['clock', 'usage', 'memory', 'disk', 'network', 'uptime', 'todayEvents', 'host', 'gpu', 'nextEvent', 'version', 'cpuFrequency', 'cpuTemperature', 'gpuFrequency', 'gpuTemperature', 'cpu', 'netSpeed', 'battery', 'commands', 'empty']

const LAYOUT_SLOTS = [
  { key: 'leftTop', area: 'top', column: 0, flex: '3 1 0', size: 'large' },
  { key: 'leftBottom', area: 'top', column: 0, flex: '2 1 0', size: 'medium' },
  { key: 'centerTop', area: 'top', column: 1, flex: '0 1 auto', maxHeight: '50%', size: 'medium' },
  { key: 'centerBottom', area: 'top', column: 1, flex: '1 1 0', size: 'medium' },
  { key: 'rightTop', area: 'top', column: 2, flex: '3 1 0', size: 'large' },
  { key: 'rightBottom', area: 'top', column: 2, flex: '2 1 0', size: 'medium' },
  { key: 'bottom1', area: 'bottom', size: 'small' },
  { key: 'bottom2', area: 'bottom', size: 'small' },
  { key: 'bottom3', area: 'bottom', size: 'small' },
  { key: 'bottom4', area: 'bottom', size: 'small' }
]

const TOP_SLOTS = LAYOUT_SLOTS.filter((slot) => slot.area === 'top')
const BOTTOM_SLOTS = LAYOUT_SLOTS.filter((slot) => slot.area === 'bottom')

const DEFAULT_LAYOUT = {
  leftTop: 'system',
  leftBottom: 'hardware',
  centerTop: 'clock',
  centerBottom: 'empty',
  rightTop: 'events',
  rightBottom: 'logs',
  bottom1: 'empty',
  bottom2: 'empty',
  bottom3: 'empty',
  bottom4: 'empty'
}

// 小卡专用模式，大卡不提供，避免布局选择过于冗杂
const SMALL_ONLY_MODES = ['memory', 'disk', 'network', 'uptime', 'todayEvents', 'host', 'gpu', 'nextEvent', 'version', 'cpu', 'cpuFrequency', 'cpuTemperature', 'gpuFrequency', 'gpuTemperature']

// 旧版独立小卡片合并到内容更完整的卡片，读取旧布局时自动映射
const LEGACY_MODE_ALIASES = {
  thermal: 'cpu',
  drives: 'disk',
  eventStats: 'todayEvents'
}

const DIARY_STORAGE_KEY = 'toas-diaries'
const DIARY_LOG_STORAGE_KEY = 'toas-diary-logs'
const SMTP_STORAGE_KEY = 'toas-smtp'

function clone(value) {
  return JSON.parse(JSON.stringify(value))
}

function loadSmtp() {
  try {
    const saved = JSON.parse(localStorage.getItem(SMTP_STORAGE_KEY) || 'null')
    return {
      host: saved?.host || '',
      port: saved?.port || 465,
      user: saved?.user || '',
      pass: saved?.pass || '',
      to: saved?.to || '',
      secure: saved?.secure !== false
    }
  } catch {
    return { host: '', port: 465, user: '', pass: '', to: '', secure: true }
  }
}

function todayKey(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export default {
  name: 'App',
  components: { TitleBar, HardwareInfoModal, EventFormModal, DayEventsModal, SmtpModal, AboutModal, CommandPaletteModal, P2PAccessModal },
  data() {
    return {
      count: 0,
      paletteOpen: false,
      dialog: dialogState,
      info: null,
      activeMenu: '',
      isMaximized: false,
      isFullscreen: false,
      cursorIdle: false,
      status: null,
      statusReceivedAt: 0,
      benchmarkRunning: false,
      benchmarkResult: null,
      benchmarkError: '',
      apiInfo: null,
      now: Date.now(),
      diaries: [],
      diaryLogs: [],
      appSettings: {
        autoStart: false,
        autoStartMinimized: false,
        defaultPage: '/ionly',
        startedHidden: false,
        requireAdmin: false,
        autoFullscreenIOnly: false,
        hardwareAcceleration: false,
        hideCursorFullscreen: true,
        confirmLeaveServer: true,
        autoConnectServer: true,
        sshKeepAlive: true,
        localApiEnabled: true,
        commandPanelEnabled: true,
        commandPanelHotkey: 'CommandOrControl+Shift+Space',
        screenshotHotkeysEnabled: true,
        screenshotRegionHotkey: 'CommandOrControl+Alt+A',
        screenshotCopyHotkey: 'CommandOrControl+Alt+S',
        screenshotPinHotkey: 'CommandOrControl+Alt+P',
        pageHotkeys: {},
        screenshotPinDoubleClickClose: true,
        screenshotRegionHotkeyRegistered: false,
        screenshotCopyHotkeyRegistered: false,
        screenshotPinHotkeyRegistered: false,
        pageHotkeyStatus: {},
        closeToTray: false,
        miniWidgetOpen: false,
        hotkeyRegistered: false,
        hotkeyError: '',
        apiRunning: false,
        isAdmin: false,
        dataDir: '',
        defaultDataDir: '',
        layoutDir: '',
        defaultLayoutDir: '',
        monitorAlerts: {
          enabled: false,
          cpuUsage: 90,
          cpuTemperature: 85,
          memoryUsage: 90,
          diskFreeGb: 5,
          duration: 10
        }
      },
      monitorAlert: null,
      monitorAlertTimer: null,
      settingsMessage: '',
      moveStoreFiles: true,
      layoutFiles: [],
      currentLayoutFile: '',
      layoutDir: '',
      layoutDirty: false,
      layoutMessage: '',
      diaryFormOpen: false,
      editingDiaryId: null,
      diaryForm: {
        title: '',
        frequency: 'daily',
        date: '',
        weekday: 1,
        time: '09:00:00',
        soundCount: 3,
        soundFile: '',
        email: false,
        triggerMode: 'time',
        skipHolidays: false,
        condition: { type: 'processExit', target: '', threshold: 10 },
        retryCount: 0,
        retryDelay: 1,
        notifyOnFail: true,
        steps: [{ type: 'none', value: '', content: '', keepRunning: false, unit: 's' }]
      },
      smtpOpen: false,
      aboutOpen: false,
      hardwareModalOpen: false,
      smtpForm: loadSmtp(),
      dayEventsDate: '',
      dayEventsOpen: false,
      layout: { ...DEFAULT_LAYOUT },
      quickCommands: {},
      previousRoute: '',
      iOnlyEditing: false,
      layoutSaving: false,
      menus: APP_MENUS
    }
  },
  computed: {
    api() {
      return window.electronAPI
    },
    isIOnly() {
      return this.$route.name === 'ionly'
    },
    isMini() {
      return this.$route.name === 'mini'
    },
    isUpdatePage() {
      return this.$route.name === 'update'
    },
    view() {
      return this.isIOnly ? 'iOnly' : this.$route.name
    },
    // 非全屏的 IOnly：首页默认只展示内容，点击 IOnly 后才进入布局编辑
    iOnlyEditMode() {
      return this.isIOnly && !this.isFullscreen && this.iOnlyEditing
    },
    // 当前路由对应的顶部菜单，用于高亮与选中动画
    currentMenu() {
      const page = PAGE_BY_ROUTE[this.$route.name] || PAGE_BY_ROUTE[this.$route.path]
      return page?.menu?.label || ''
    },
    layoutColumns() {
      return [0, 1, 2].map((column) => TOP_SLOTS.filter((slot) => slot.column === column))
    },
    clockTime() {
      const d = new Date(this.now)
      return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
    },
    clockDate() {
      const d = new Date(this.now)
      const weekdays = ['日', '一', '二', '三', '四', '五', '六']
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} 星期${weekdays[d.getDay()]}`
    },
    benchmarkScale() {
      const result = this.benchmarkResult
      if (!result || !result.single.opsPerSecond) return '—'
      return (result.multi.opsPerSecond / result.single.opsPerSecond).toFixed(2)
    },
    smtpConfigured() {
      const form = this.smtpForm
      return Boolean(form.host && form.user && form.pass && form.to)
    },
    selectedEvent() {
      return this.diaries.find((item) => item.id === this.$route.params.id) || null
    },
    selectedEventLogs() {
      return this.diaryLogs.filter((log) => log.eventId === this.$route.params.id)
    },
    // 状态每 2.5 秒刷新，运行时长通过本地秒表补足
    liveSystemUptime() {
      if (!this.status) return null
      if (!this.statusReceivedAt) return this.status.systemUptime
      return this.status.systemUptime + Math.max(0, Math.floor((this.now - this.statusReceivedAt) / 1000))
    },
    liveAppUptime() {
      if (!this.status) return null
      if (!this.statusReceivedAt) return this.status.appUptime
      return this.status.appUptime + Math.max(0, Math.floor((this.now - this.statusReceivedAt) / 1000))
    },
    // “显示全部”弹窗中的完整硬件与运行环境信息
    hardwareGroups() {
      const s = this.status
      const mem = s ? s.memory : null
      const storage = s ? s.storage : null
      const display = s ? s.display : null
      const drives = storage && Array.isArray(storage.drives) ? storage.drives : []
      const peripherals = s && Array.isArray(s.peripherals) ? s.peripherals : []
      const peripheralLabels = { Keyboard: '键盘', Mouse: '鼠标', AudioEndpoint: '音频设备' }

      return [
        {
          title: '系统',
          items: [
            { label: '计算机名', value: s ? s.hostname : '—' },
            { label: '操作系统', value: s ? s.platform : '—' },
            { label: '内核版本', value: s ? s.kernel : '—' },
            { label: '局域网 IP', value: s && s.ip ? s.ip : '—' },
            { label: '系统运行', value: s ? formatDuration(this.liveSystemUptime) : '—' },
            { label: '应用运行', value: s ? formatDuration(this.liveAppUptime) : '—' }
          ]
        },
        {
          title: '处理器',
          items: [
            { label: '型号', value: s ? s.cpuModel : '—' },
            { label: '逻辑核心', value: s ? String(s.cpuCores) : '—' },
            { label: '当前频率', value: s ? formatFrequencyMhz(s.cpuFrequency) : '—' },
            { label: '温度', value: s ? formatTemperature(s.cpuTemperature) : '—' }
          ]
        },
        {
          title: '内存',
          items: [
            { label: '内存型号', value: s && s.memoryModel ? s.memoryModel : '—' },
            { label: '总容量', value: mem ? formatBytes(mem.total) : '—' },
            { label: '已使用', value: mem ? formatBytes(mem.used) : '—' },
            { label: '可用', value: mem ? formatBytes(mem.free) : '—' },
            { label: '使用率', value: mem ? `${mem.usage}%` : '—' }
          ]
        },
        {
          title: '显卡与存储',
          items: [
            { label: '显卡型号', value: s && s.gpu ? s.gpu : '—' },
            { label: '显卡频率', value: s ? formatFrequencyMhz(s.gpuFrequency) : '—' },
            { label: '显卡温度', value: s ? formatTemperature(s.gpuTemperature) : '—' },
            { label: '存储总量', value: storage ? formatBytes(storage.total) : '—' },
            { label: '存储可用', value: storage ? formatBytes(storage.free) : '—' }
          ]
        },
        {
          title: '显示器',
          items: display
            ? [
                { label: '数量', value: `${display.count} 台` },
                { label: '分辨率', value: `${Math.round(display.width * display.scaleFactor)} × ${Math.round(display.height * display.scaleFactor)}` },
                { label: '刷新率', value: display.refreshRate ? `${display.refreshRate} Hz` : '—' },
                { label: '缩放', value: `${Math.round(display.scaleFactor * 100)}%` },
                { label: '色深', value: display.colorDepth ? `${display.colorDepth} 位` : '—' }
              ]
            : [{ label: '显示器', value: '—' }]
        },
        {
          title: '磁盘',
          items: drives.length
            ? drives.map((drive) => ({
                label: drive.name || '磁盘',
                value: `${formatBytes(drive.free)} 可用 / ${formatBytes(drive.total)}`
              }))
            : [{ label: '磁盘', value: '—' }]
        },
        {
          title: '外设',
          items: peripherals.length
            ? peripherals.slice(0, 6).map((item) => ({
                label: peripheralLabels[item.type] || '设备',
                value: item.name
              }))
            : [{ label: '外设', value: '—' }]
        },
        {
          title: '运行环境',
          items: [
            { label: '应用版本', value: s ? `v${s.appVersion}` : '—' },
            { label: 'Electron', value: s ? s.electron : '—' },
            { label: 'Chrome', value: s ? s.chrome : '—' },
            { label: 'Node', value: s ? s.node : '—' }
          ]
        }
      ]
    },
    dayEvents() {
      return this.dayEventsDate
        ? this.diaries
            .filter((diary) => eventOccursOnDate(diary, this.dayEventsDate))
            .sort((a, b) => String(a.time).localeCompare(String(b.time)))
        : []
    },
    // 路由页面所需的 props 与事件
    viewProps() {
      const name = this.$route.name
      if (name === 'home') return { count: this.count, info: this.info }
      if (name === 'hardware') {
        return {
          status: this.status,
          running: this.benchmarkRunning,
          result: this.benchmarkResult,
          error: this.benchmarkError,
          scale: this.benchmarkScale,
          hasApi: Boolean(this.api)
        }
      }
      if (name === 'events') return { diaries: this.diaries }
      if (name === 'eventDetail') return { event: this.selectedEvent, logs: this.selectedEventLogs }
      if (name === 'settings') {
        return {
          settings: this.appSettings,
          message: this.settingsMessage,
          moveFiles: this.moveStoreFiles,
          info: this.info
        }
      }
      return {}
    },
    viewEvents() {
      const name = this.$route.name
      if (name === 'home') {
        return { increment: () => { this.count += 1 } }
      }
      if (name === 'hardware') {
        return { run: this.runCpuBenchmark }
      }
      if (name === 'events') {
        return {
          'new-event': () => this.openDiaryForm(),
          'open-smtp': () => { this.smtpOpen = true },
          'open-detail': this.openEventDetail,
          'edit-event': this.openDiaryForm,
          'remove-event': this.removeDiary
        }
      }
      if (name === 'eventDetail') {
        return {
          back: this.closeEventDetail,
          trigger: this.triggerSelectedEvent,
          edit: this.editSelectedEvent,
          'clear-logs': () => this.clearEventLogs(this.selectedEvent?.id)
        }
      }
      if (name === 'settings') {
        return {
          'update-setting': this.updateSetting,
          'update:move-files': (value) => { this.moveStoreFiles = value },
          'pick-data-dir': this.pickDataDir,
          'reset-data-dir': this.resetDataDir,
          'relaunch-admin': this.relaunchAsAdmin,
          'pick-layout-dir': this.pickLayoutDir,
          'reset-layout-dir': this.resetLayoutDir,
          'backup-config': this.backupConfig,
          'restore-config': this.restoreConfig,
          'show-about': () => { this.aboutOpen = true },
          'dismiss-message': () => { this.settingsMessage = '' },
          notify: (text) => { this.settingsMessage = String(text || '') }
        }
      }
      return {}
    },
    iOnlyProps() {
      return {
        fullscreen: this.isFullscreen,
        editMode: this.iOnlyEditMode,
        layoutMessage: this.layoutMessage,
        layoutDir: this.layoutDir,
        layoutFiles: this.layoutFiles,
        currentLayoutFile: this.currentLayoutFile,
        layoutDirty: this.layoutDirty,
        layoutSaving: this.layoutSaving,
        layoutColumns: this.layoutColumns,
        bottomSlots: BOTTOM_SLOTS,
        layout: this.layout,
        slotCommands: this.quickCommands,
        modeLabel: this.modeLabel,
        modeOptions: this.modeOptions,
        status: this.status,
        systemUptime: this.liveSystemUptime,
        appUptime: this.liveAppUptime,
        diaries: this.diaries,
        logs: this.diaryLogs,
        clockTime: this.clockTime,
        clockDate: this.clockDate
      }
    },
    iOnlyEvents() {
      return {
        'change-layout': this.changeLayout,
        'save-layout': this.saveLayout,
        'create-layout': this.createLayout,
        'import-layout': this.importLayout,
        'export-layout': this.exportLayout,
        'toggle-fullscreen': () => this.api?.toggleFullscreen?.(),
        'update-mode': this.setSlotMode,
        'update-commands': this.setSlotCommands,
        'show-hardware': () => { this.hardwareModalOpen = true },
        'open-smtp': () => { this.smtpOpen = true },
        'add-event': () => this.openDiaryForm(),
        'select-day': this.openDayEvents,
        'edit-event': this.openDiaryForm,
        'remove-event': this.removeDiary,
        'click-event': this.handleDiaryClick
      }
    },
    // 暴露给 /data 接口的页面状态
    toasState() {
      return {
        view: this.view,
        fullscreen: this.isFullscreen,
        isMaximized: this.isMaximized,
        systemInfo: this.info,
        status: this.status
      }
    }
  },
  watch: {
    // 每次进入首页都直接从 .iolyt 文件重新读取布局，避免继续显示内存中未保存的布局
    '$route.name'(name) {
      if (name === 'ionly') this.loadLayouts()
    },
    toasState: {
      handler(value) {
        window.__TOAS_STATE__ = { ...value, updatedAt: new Date().toISOString() }
      },
      deep: true,
      immediate: true
    },
    settingsMessage(value) {
      if (this.settingsMessageTimer) {
        clearTimeout(this.settingsMessageTimer)
        this.settingsMessageTimer = null
      }
      if (!value) return
      this.settingsMessageTimer = setTimeout(() => {
        this.settingsMessageTimer = null
        this.settingsMessage = ''
      }, 3000)
    }
  },
  created() {
    this.stopMaximizeListener = null
    this.stopFullscreenListener = null
    this.stopEventsListener = null
    this.stopEventSoundListener = null
    this.clockTimer = null
    this.statusTimer = null
    this.cursorTimer = null
    this.settingsMessageTimer = null
  },
  async mounted() {
    if (this.isMini) return
    window.addEventListener('click', this.closeMenu)
    window.addEventListener('keydown', this.handleKeydown)
    window.addEventListener('mousemove', this.handleCursorActivity)
    window.addEventListener('mousedown', this.handleCursorActivity)
    window.addEventListener('wheel', this.handleCursorActivity, { passive: true })

    this.clockTimer = setInterval(() => {
      this.now = Date.now()
    }, 1000)

    const api = this.api
    if (!api) return

    // 存在已下载的待安装更新时，启动后自动进入更新进度页面并执行安装
    let startupUpdatePending = false
    try {
      const updateState = await api.getUpdateState?.()
      if (updateState?.ok && updateState.pending) {
        startupUpdatePending = true
        await this.$router.replace({ name: 'update', query: { auto: '1' } }).catch(() => {})
      }
    } catch {
      // 读取更新状态失败不影响正常启动
    }

    this.info = await api.getSystemInfo()
    this.apiInfo = await api.getApiInfo()
    await this.refreshStatus()
    await this.loadEventsData()
    await this.loadSettingsData()
    // 首页即 IOnly 非全屏模式，启动时需要恢复上次使用的布局
    await this.loadLayouts()

    if (!startupUpdatePending) {
      const startupPage = this.appSettings.defaultPage || '/ionly'
      await this.$router.replace(startupPage).catch(() => {})
    }

    // 开启“开机自动进入全屏 IOnly”时，启动后直接进入全屏预览
    if (this.appSettings.autoFullscreenIOnly && this.isIOnly && !this.isFullscreen && !this.appSettings.startedHidden) {
      this.api.enterFullscreen?.()
    }

    // 把本机邮件配置同步给主进程，供全局事件调度发送邮件
    api.setSmtp?.({
      host: this.smtpForm.host.trim(),
      port: Number(this.smtpForm.port) || 465,
      user: this.smtpForm.user.trim(),
      pass: this.smtpForm.pass,
      to: this.smtpForm.to.trim(),
      secure: this.smtpForm.secure
    })

    this.stopEventsListener = api.onEventsUpdated?.((data = {}) => {
      const nextEvents = Array.isArray(data.events) ? data.events : []
      this.diaries = nextEvents
      this.diaryLogs = Array.isArray(data.logs) ? data.logs : []
    })
    this.stopMonitorAlertListener = api.onMonitorAlert?.((payload = {}) => {
      this.monitorAlert = payload
      if (this.monitorAlertTimer) clearTimeout(this.monitorAlertTimer)
      this.monitorAlertTimer = setTimeout(() => {
        this.monitorAlert = null
        this.monitorAlertTimer = null
      }, 6000)
    })
    this.stopEventSoundListener = api.onEventSound?.((payload = {}) => {
      const times = Math.max(1, Math.min(20, Number(payload.count) || 1))
      if (payload.file) {
        this.playAudioFile(payload.file, times)
      } else {
        api.playDiarySound?.(times)
      }
    })

    this.stopCommandPanelListener = api.onCommandPanelOpen?.(() => this.openPalette())
    this.stopNavigateListener = api.onNavigate?.((route) => {
      if (route === '/ionly') {
        this.runAction('openHome')
      } else if (route === '/ionly-fullscreen') {
        this.runAction('openHome').then(() => this.api?.enterFullscreen?.())
      } else if (route) {
        this.openPaletteRoute(route)
      }
    })
    this.stopRequestFullscreenListener = api.onRequestFullscreen?.(() => {
      this.api?.enterFullscreen?.()
    })

    this.stopMaximizeListener = api.onMaximizeChange((value) => {
      this.isMaximized = value
    })
    this.stopFullscreenListener = api.onFullscreenChange((value) => {
      this.isFullscreen = value
      if (value) this.refreshStatus()
      this.resetCursorIdle()
    })

    this.statusTimer = setInterval(this.refreshStatus, 2500)
  },
  beforeUnmount() {
    this.stopMaximizeListener?.()
    this.stopFullscreenListener?.()
    this.stopEventsListener?.()
    this.stopEventSoundListener?.()
    this.stopMonitorAlertListener?.()
    if (this.settingsMessageTimer) {
      clearTimeout(this.settingsMessageTimer)
      this.settingsMessageTimer = null
    }
    this.stopCommandPanelListener?.()
    this.stopNavigateListener?.()
    this.stopRequestFullscreenListener?.()
    if (this.monitorAlertTimer) clearTimeout(this.monitorAlertTimer)
    if (this.clockTimer) clearInterval(this.clockTimer)
    if (this.statusTimer) clearInterval(this.statusTimer)
    if (this.cursorTimer) clearTimeout(this.cursorTimer)
    window.removeEventListener('click', this.closeMenu)
    window.removeEventListener('keydown', this.handleKeydown)
    window.removeEventListener('mousemove', this.handleCursorActivity)
    window.removeEventListener('mousedown', this.handleCursorActivity)
    window.removeEventListener('wheel', this.handleCursorActivity)
  },
  methods: {
    modeOptions(size) {
      return size === 'small'
        ? PANEL_MODES.filter((mode) => COMPACT_MODES.includes(mode.value))
        : PANEL_MODES.filter((mode) => !SMALL_ONLY_MODES.includes(mode.value))
    },
    modeLabel(mode) {
      return PANEL_MODES.find((item) => item.value === mode)?.label || '空白'
    },
    normalizeLayout(saved) {
      const source = saved && typeof saved === 'object' ? saved : {}
      const result = { ...DEFAULT_LAYOUT }
      // 不再按栏位尺寸限制模式；仅识别已知模式，未知或缺失时回退为空白卡片
      for (const slot of LAYOUT_SLOTS) {
        const mode = LEGACY_MODE_ALIASES[source[slot.key]] || source[slot.key]
        result[slot.key] = PANEL_MODES.some((item) => item.value === mode) ? mode : 'empty'
      }
      return result
    },
    setSlotMode(key, mode) {
      if (!mode || this.layout[key] === mode) return
      this.layout[key] = mode
      this.layoutDirty = true
      this.layoutMessage = '布局已修改，点击“保存”后写入文件'
    },
    async loadQuickCommands() {
      if (!this.api?.getQuickCommands) return
      const data = await this.api.getQuickCommands()
      this.quickCommands = data && typeof data === 'object' ? data : {}
    },
    async setSlotCommands(key, commands) {
      const next = { ...this.quickCommands, [key]: commands }
      this.quickCommands = next
      const result = await this.api?.saveQuickCommands?.(clone(next))
      if (result?.ok && result.commands) this.quickCommands = result.commands
    },
    toggleMenu(name) {
      this.activeMenu = this.activeMenu === name ? '' : name
    },
    async runAction(action, query = null) {
      this.activeMenu = ''
      const page = PAGE_BY_ACTION[action]
      if (page?.route) {
        const target = page.route
        const wasIOnly = this.isIOnly
        // 布局有未保存修改时，离开编辑页或重新进入首页都先确认
        if (this.layoutDirty && (target === '/ionly' || wasIOnly)) {
          const confirmed = await showDialog({
            title: '未保存的布局',
            message:
              target === '/ionly'
                ? '当前布局尚未保存，重新进入首页将丢弃未保存的修改，是否继续？'
                : '当前布局尚未保存，进入新页面将丢失未保存的修改，是否继续？',
            confirmText: target === '/ionly' ? '继续' : '进入新页面',
            cancelText: '取消'
          })
          if (!confirmed) return
          this.layoutDirty = false
        }
        // 通过菜单进入 IOnly（首页）时不显示布局编辑控件
        this.iOnlyEditing = false
        if (wasIOnly) {
          this.api?.exitFullscreen?.()
          this.isFullscreen = false
        }
        if (target === '/ionly' && wasIOnly) {
          // 已在首页再次点击首页：直接读取 .iolyt 文件刷新布局
          await this.loadLayouts()
          return
        }
        this.$router.push(query ? { path: target, query } : target)
        return
      }
      this.api?.[action]?.()
    },
    openPalette() {
      this.activeMenu = ''
      this.paletteOpen = true
    },
    async openPaletteRoute(route) {
      if (route === '/cpu') {
        await this.runAction('openHardware', { tab: 'cpu' })
        return
      }
      if (route === '/build') {
        await this.runAction('openHardware', { tab: 'build' })
        return
      }
      const page = PAGE_BY_ROUTE[route]
      if (page?.action) await this.runAction(page.action)
    },
    async runPaletteAction(action) {
      if (action === 'paletteScreenshot') {
        await this.api?.startRegionCapture?.()
        return
      }
      if (action === 'paletteScreenshotCopy') {
        await this.api?.quickCaptureCopy?.()
        return
      }
      if (action === 'paletteScreenshotPin') {
        await this.api?.quickCapturePin?.()
        return
      }
      if (action === 'paletteToggleMini') {
        const result = await this.api?.toggleMini?.()
        this.appSettings.miniWidgetOpen = Boolean(result?.open ?? this.appSettings.miniWidgetOpen)
        return
      }
      if (action === 'paletteFullscreen') {
        if (!this.isIOnly) await this.runAction('openHome')
        this.api?.toggleFullscreen?.()
        return
      }
      if (action === 'paletteNewEvent') {
        this.openDiaryForm()
        return
      }
      if (action === 'paletteHardware') {
        this.hardwareModalOpen = true
        return
      }
      if (action === 'paletteSmtp') {
        this.smtpOpen = true
      }
    },
    async handlePaletteRun(item) {
      this.paletteOpen = false
      if (!item) return
      if (item.type === 'event') {
        await this.runAction('openEvents')
        if (item.event) this.openEventDetail(item.event)
        return
      }
      if (item.type === 'tool') {
        await this.runAction('openTools', item.toolQuery)
        return
      }
      if (String(item.action || '').startsWith('palette')) {
        await this.runPaletteAction(item.action)
        return
      }
      if (item.action) await this.runAction(item.action)
    },
    async backupConfig() {
      this.settingsMessage = ''
      const result = await this.api?.backupConfig?.()
      if (result?.canceled) return
      this.settingsMessage = result?.ok
        ? `配置已备份到 ${result.path}（数据文件 ${result.dataCount} 个，布局 ${result.layoutCount} 个）`
        : result?.error || '备份失败'
    },
    async restoreConfig() {
      this.settingsMessage = ''
      const confirmed = await showDialog({
        title: '恢复配置',
        message: '恢复后将使用备份中的设置、事件、服务器配置与布局覆盖当前数据，是否继续？',
        confirmText: '恢复'
      })
      if (!confirmed) return
      const result = await this.api?.restoreConfig?.()
      if (result?.canceled) return
      if (!result?.ok) {
        this.settingsMessage = result?.error || '恢复失败'
        return
      }
      await this.loadSettingsData()
      await this.loadEventsData()
      await this.loadLayouts()
      this.settingsMessage = `已恢复配置（数据文件 ${result.dataCount} 个，布局 ${result.layoutCount} 个）`
    },
    // 全屏且开启自动隐藏时，8 秒无鼠标操作隐藏光标
    resetCursorIdle() {
      this.cursorIdle = false
      if (this.cursorTimer) {
        clearTimeout(this.cursorTimer)
        this.cursorTimer = null
      }
      if (!this.isFullscreen || !this.appSettings.hideCursorFullscreen) return
      this.cursorTimer = setTimeout(() => {
        this.cursorIdle = true
      }, 8000)
    },
    handleCursorActivity() {
      if (this.cursorIdle) {
        this.resetCursorIdle()
        return
      }
      if (!this.isFullscreen || !this.appSettings.hideCursorFullscreen) return
      if (this.cursorTimer) clearTimeout(this.cursorTimer)
      this.cursorTimer = setTimeout(() => {
        this.cursorIdle = true
      }, 8000)
    },
    async runCpuBenchmark() {
      if (!this.api || this.benchmarkRunning) return
      this.benchmarkRunning = true
      this.benchmarkError = ''
      try {
        this.benchmarkResult = await this.api.runCpuBenchmark()
      } catch {
        this.benchmarkError = '测试失败，请稍后重试'
      } finally {
        this.benchmarkRunning = false
      }
    },
    closeMenu() {
      this.activeMenu = ''
    },
    async refreshStatus() {
      if (!this.api) return
      this.status = await this.api.getStatus()
      // 以主进程采样时间为基准，避免缓存造成运行时长跳变
      this.statusReceivedAt = this.status?.time ? Date.parse(this.status.time) : Date.now()
    },
    // 首页 编辑/取消 按钮：取消时若有未保存修改先确认，并恢复为上次保存的布局
    async toggleIOnlyEdit() {
      this.activeMenu = ''
      if (!this.iOnlyEditing) {
        this.iOnlyEditing = true
        this.layoutMessage = ''
        return
      }
      if (this.layoutDirty) {
        const confirmed = await showDialog({
          title: '放弃未保存的布局修改',
          message: '当前布局有未保存的修改，取消编辑后将恢复为上次保存的布局，是否继续？',
          confirmText: '放弃修改',
          cancelText: '继续编辑'
        })
        if (!confirmed) return
        await this.loadLayouts(this.currentLayoutFile)
      }
      this.iOnlyEditing = false
    },
    async confirmLayoutDiscard(message) {
      if (!this.layoutDirty) return true
      return await showDialog({
        title: '未保存的布局',
        message,
        confirmText: '继续',
        cancelText: '取消'
      })
    },
    async loadLayouts(name) {
      if (!this.api?.loadLayout) return
      const data = await this.api.loadLayout(name || '')
      if (!data) return
      this.layoutFiles = Array.isArray(data.files) ? data.files : []
      this.currentLayoutFile = data.current || ''
      this.layoutDir = data.dir || ''
      Object.assign(this.layout, this.normalizeLayout(data.layout))
      this.layoutDirty = false
      this.layoutMessage = ''
      await this.loadQuickCommands()
    },
    async changeLayout(event) {
      const name = event.target.value
      if (!name || name === this.currentLayoutFile) return
      if (name && !(await this.confirmLayoutDiscard('当前布局有未保存的修改，切换后将丢失，是否继续？'))) {
        event.target.value = this.currentLayoutFile
        return
      }
      await this.loadLayouts(name)
    },
    async saveLayout() {
      if (!this.api?.saveLayout || this.layoutSaving) return
      this.layoutSaving = true
      try {
        const data = await this.api.saveLayout(this.currentLayoutFile, clone(this.layout))
        if (!data?.ok) {
          this.layoutMessage = data?.error || '保存失败'
          return
        }
        this.layoutFiles = Array.isArray(data.files) ? data.files : this.layoutFiles
        this.currentLayoutFile = data.current || this.currentLayoutFile
        this.layoutDirty = false
        this.layoutMessage = '布局已保存'
      } finally {
        this.layoutSaving = false
      }
    },
    async createLayout() {
      if (!this.api?.createLayout || this.layoutSaving) return
      if (!(await this.confirmLayoutDiscard('当前布局有未保存的修改，新增布局将丢失这些修改，是否继续？'))) return
      this.layoutSaving = true
      try {
        const data = await this.api.createLayout()
        if (!data?.ok) {
          this.layoutMessage = data?.error || '新增布局失败'
          return
        }
        this.layoutFiles = Array.isArray(data.files) ? data.files : []
        this.currentLayoutFile = data.current || ''
        Object.assign(this.layout, this.normalizeLayout(data.layout))
        this.layoutDirty = false
        this.layoutMessage = `已新增 ${data.current}`
        await this.loadQuickCommands()
      } finally {
        this.layoutSaving = false
      }
    },
    async importLayout() {
      if (!this.api?.importLayout || this.layoutSaving) return
      if (!(await this.confirmLayoutDiscard('当前布局有未保存的修改，导入布局将丢失这些修改，是否继续？'))) return
      this.layoutSaving = true
      let data = null
      try {
        data = await this.api.importLayout()
      } finally {
        this.layoutSaving = false
      }
      if (data?.canceled) return
      if (!data?.ok) {
        this.layoutMessage = data?.error || '导入失败'
        return
      }
      this.layoutFiles = Array.isArray(data.files) ? data.files : []
      this.currentLayoutFile = data.current || ''
      Object.assign(this.layout, this.normalizeLayout(data.layout))
      this.layoutDirty = false
      this.layoutMessage = `已导入 ${data.current}`
    },
    async exportLayout() {
      if (!this.api?.exportLayout) return
      const data = await this.api.exportLayout(this.currentLayoutFile, clone(this.layout))
      if (data?.canceled) return
      this.layoutMessage = data?.ok ? `已导出到 ${data.path}` : data?.error || '导出失败'
    },
    async pickLayoutDir() {
      this.settingsMessage = ''
      const result = await this.api?.pickLayoutDir?.()
      if (!result?.ok) return
      await this.updateSetting('layoutDir', result.path)
      await this.loadLayouts()
      this.settingsMessage = '布局目录已更新'
    },
    async resetLayoutDir() {
      this.settingsMessage = ''
      const confirmed = await showDialog({
        title: '恢复默认布局目录',
        message: '确定恢复默认布局目录吗？',
        confirmText: '恢复默认'
      })
      if (!confirmed) return
      await this.updateSetting('layoutDir', '')
      await this.loadLayouts()
      this.settingsMessage = '已恢复默认布局目录'
    },
    exitIOnlyFullscreen() {
      if (this.api?.exitFullscreen) {
        this.api.exitFullscreen()
        return
      }
      document.exitFullscreen?.()
      this.isFullscreen = false
    },
    handleKeydown(event) {
      if ((event.ctrlKey || event.metaKey) && String(event.key || '').toLowerCase() === 'k') {
        event.preventDefault()
        if (this.isMini) return
        this.paletteOpen = !this.paletteOpen
        return
      }
      if (this.paletteOpen) {
        if (event.key === 'Escape') {
          event.preventDefault()
          this.paletteOpen = false
        }
        return
      }
      if (event.key === 'F11') {
        if (!this.isIOnly) return
        event.preventDefault()
        this.api?.toggleFullscreen?.()
        return
      }
      if (event.key !== 'Escape') return
      // 全局确认弹窗打开时交给弹窗自己处理
      if (this.dialog.visible) return
      if (this.hardwareModalOpen) {
        this.hardwareModalOpen = false
        return
      }
      if (this.diaryFormOpen) {
        this.$refs.eventFormModal?.close?.()
        return
      }
      if (this.smtpOpen) {
        this.smtpOpen = false
        return
      }
      this.closeMenu()
      // IOnly 下 Esc 仅退出全屏，不离开当前页面
      if (this.isIOnly && this.isFullscreen) this.exitIOnlyFullscreen()
    },
    // 事件数据由主进程统一保存到 events.ryiod，并在程序运行期间全局调度
    async loadEventsData() {
      if (!this.api?.getEvents) return
      const data = await this.api.getEvents()
      const mainEvents = Array.isArray(data?.events) ? data.events : []
      const mainLogs = Array.isArray(data?.logs) ? data.logs : []

      this.diaries = mainEvents
      this.diaryLogs = mainLogs
    },
    persistEvents(logs = null) {
      const payload = clone(this.diaries)
      if (!this.api?.saveEvents) return Promise.resolve()
      const logsPayload = Array.isArray(logs) ? clone(logs) : undefined
      return Promise.resolve(this.api.saveEvents(payload, logsPayload))
        .then((result) => {
          if (!result?.ok) console.warn('[renderer] 保存事件返回失败')
          return result
        })
        .catch((error) => {
          console.warn(`[renderer] 保存事件异常：${error?.message || error}`)
          return null
        })
    },
    async loadSettingsData() {
      if (!this.api?.getSettings) return
      const data = await this.api.getSettings()
      if (!data) return
      this.applySettings(data)
      this.layoutDir = data.layoutDir || ''
    },
    applySettings(data) {
      this.appSettings = {
        autoStart: Boolean(data.autoStart),
        autoStartMinimized: Boolean(data.autoStartMinimized),
        defaultPage: data.defaultPage || '/ionly',
        startedHidden: Boolean(data.startedHidden),
        requireAdmin: Boolean(data.requireAdmin),
        autoFullscreenIOnly: Boolean(data.autoFullscreenIOnly),
        hardwareAcceleration: Boolean(data.hardwareAcceleration),
        hideCursorFullscreen: data.hideCursorFullscreen !== false,
        confirmLeaveServer: data.confirmLeaveServer !== false,
        autoConnectServer: data.autoConnectServer !== false,
        sshKeepAlive: data.sshKeepAlive !== false,
        localApiEnabled: data.localApiEnabled !== false,
        commandPanelEnabled: data.commandPanelEnabled !== false,
        commandPanelHotkey: data.commandPanelHotkey || 'CommandOrControl+Shift+Space',
        screenshotHotkeysEnabled: data.screenshotHotkeysEnabled !== false,
        screenshotRegionHotkey: data.screenshotRegionHotkey || 'CommandOrControl+Alt+A',
        screenshotCopyHotkey: data.screenshotCopyHotkey || 'CommandOrControl+Alt+S',
        screenshotPinHotkey: data.screenshotPinHotkey || 'CommandOrControl+Alt+P',
        pageHotkeys: data.pageHotkeys && typeof data.pageHotkeys === 'object' ? { ...data.pageHotkeys } : {},
        screenshotPinDoubleClickClose: data.screenshotPinDoubleClickClose !== false,
        screenshotRegionHotkeyRegistered: Boolean(data.screenshotRegionHotkeyRegistered),
        screenshotCopyHotkeyRegistered: Boolean(data.screenshotCopyHotkeyRegistered),
        screenshotPinHotkeyRegistered: Boolean(data.screenshotPinHotkeyRegistered),
        pageHotkeyStatus: data.pageHotkeyStatus && typeof data.pageHotkeyStatus === 'object' ? { ...data.pageHotkeyStatus } : {},
        closeToTray: Boolean(data.closeToTray),
        miniWidgetOpen: Boolean(data.miniWidgetOpen),
        hotkeyRegistered: Boolean(data.hotkeyRegistered),
        hotkeyError: data.hotkeyError || '',
        apiRunning: Boolean(data.apiRunning),
        isAdmin: Boolean(data.isAdmin),
        dataDir: data.dataDir || '',
        defaultDataDir: data.defaultDataDir || '',
        layoutDir: data.layoutDir || '',
        defaultLayoutDir: data.defaultLayoutDir || '',
        monitorAlerts: {
          enabled: false,
          cpuUsage: 90,
          cpuTemperature: 85,
          memoryUsage: 90,
          diskFreeGb: 5,
          duration: 10,
          ...(data.monitorAlerts && typeof data.monitorAlerts === 'object' ? data.monitorAlerts : {})
        }
      }
    },
    handleDialogConfirm() {
      resolveDialog(true)
    },
    handleDialogCancel() {
      resolveDialog(false)
    },
    async updateSetting(key, value, extra = {}) {
      if (!this.api?.updateSettings) return
      const data = await this.api.updateSettings({ [key]: value, ...extra })
      if (!data) return
      this.applySettings(data)
      this.resetCursorIdle()
      if (key === 'dataDir') {
        this.settingsMessage = extra.moveFiles ? '数据目录已更新，旧 ryiod 文件已移动' : '数据目录已更新'
      }
      if (key === 'requireAdmin') {
        this.settingsMessage = value
          ? '已开启：双击程序将自动请求管理员权限，点击「以管理员重启」可立即生效'
          : '已关闭：下次启动将按普通权限运行'
      }
      if (key === 'hardwareAcceleration') {
        this.settingsMessage = value
          ? '已开启硬件加速，重启 ToAS工具箱 后生效'
          : '已关闭硬件加速，重启 ToAS工具箱 后生效'
      }
      if (key === 'defaultPage') {
        this.settingsMessage = '默认打开页面已更新，下次启动生效'
      }
    },
    async pickDataDir() {
      this.settingsMessage = ''
      const result = await this.api?.pickDataDir?.()
      if (!result?.ok) return
      await this.updateSetting('dataDir', result.path, { moveFiles: this.moveStoreFiles })
    },
    async resetDataDir() {
      this.settingsMessage = ''
      const confirmed = await showDialog({
        title: '恢复默认数据目录',
        message: '确定恢复默认数据目录吗？现有数据文件将按当前迁移设置处理。',
        confirmText: '恢复默认'
      })
      if (!confirmed) return
      await this.updateSetting('dataDir', '', { moveFiles: this.moveStoreFiles })
      this.settingsMessage = '已恢复默认数据目录'
    },
    async relaunchAsAdmin() {
      this.settingsMessage = ''
      const result = await this.api?.relaunchAdmin?.()
      this.settingsMessage = result?.ok ? '正在以管理员身份重启…' : result?.error || '操作失败'
    },
    openDayEvents(dateKey) {
      this.dayEventsDate = dateKey
      this.dayEventsOpen = true
    },
    openDayEventForm() {
      const date = this.dayEventsDate
      const now = new Date()
      const isToday = date === todayKey(now)
      this.dayEventsOpen = false
      this.openDiaryForm(null, {
        date,
        time: isToday ? `${pad(now.getHours())}:${pad(now.getMinutes())}:00` : '09:00:00'
      })
    },
    editDayEvent(diary) {
      this.dayEventsOpen = false
      this.openDiaryForm(diary)
    },
    formatDayTitle(key) {
      const [year, month, day] = String(key || '').split('-')
      if (!year || !month || !day) return key || ''
      return `${year} 年 ${Number(month)} 月 ${Number(day)} 日`
    },
    openDiaryForm(diary = null, preset = null) {
      this.editingDiaryId = diary ? diary.id : null
      const actions = getEventActions(diary).map((action) => {
        const normalized = normalizeAction(action)
        return {
          type: normalized.type,
          value: normalized.value,
          content: normalized.content,
          keepRunning: normalized.keepRunning,
          unit: normalized.unit
        }
      })
      const condition = diary?.condition && typeof diary.condition === 'object' ? diary.condition : {}
      Object.assign(this.diaryForm, {
        title: diary ? diary.title : '',
        frequency: diary ? diary.frequency : preset?.date ? 'date' : 'daily',
        date: diary?.date || preset?.date || todayKey(),
        weekday: diary ? diary.weekday || 1 : 1,
        time: diary ? diary.time : preset?.time || '09:00:00',
        soundCount: diary ? diary.soundCount : 3,
        soundFile: diary?.soundFile || '',
        email: diary ? Boolean(diary.email) : false,
        triggerMode: diary?.triggerMode || 'time',
        skipHolidays: Boolean(diary?.skipHolidays),
        condition: {
          type: condition.type || 'processExit',
          target: condition.target || '',
          threshold: Number(condition.threshold) || (condition.type === 'systemIdle' ? 300 : 10)
        },
        retryCount: Number(diary?.retryCount) || 0,
        retryDelay: Number.isFinite(Number(diary?.retryDelay)) ? Number(diary.retryDelay) : 1,
        notifyOnFail: diary ? diary.notifyOnFail !== false : true,
        steps: actions.length ? actions : [{ type: 'none', value: '', content: '', keepRunning: false, unit: 's' }]
      })
      this.diaryFormOpen = true
    },
    saveDiary() {
      const form = this.diaryForm
      if (!form.title.trim()) return
      if (form.triggerMode !== 'click' && form.triggerMode !== 'condition' && !form.time) return
      if (form.triggerMode !== 'click' && form.triggerMode !== 'condition' && form.frequency === 'date' && !form.date) return
      if (
        form.triggerMode === 'condition' &&
        !['networkChange', 'systemIdle', 'networkDown', 'diskLow'].includes(form.condition?.type || 'processExit') &&
        !String(form.condition?.target || '').trim()
      ) return
      // 等待步骤使用 number 输入框，v-model 会把值转成数字，这里统一转字符串再校验
      if (form.steps.some((step) => step.type !== 'none' && !String(step.value ?? '').trim())) return

      const payload = {
        title: form.title.trim(),
        frequency: form.frequency,
        date: form.frequency === 'date' ? form.date : '',
        weekday: form.frequency === 'weekly' ? form.weekday : 1,
        time: form.time,
        soundCount: Math.max(0, Math.min(20, Number(form.soundCount) || 0)),
        soundFile: form.soundFile.trim(),
        email: form.email,
        triggerMode: form.triggerMode,
        skipHolidays: ['daily', 'weekly', 'workday'].includes(form.frequency) ? Boolean(form.skipHolidays) : false,
        condition: form.triggerMode === 'condition'
          ? {
              type: form.condition?.type || 'processExit',
              target: form.condition?.type === 'systemIdle' ? '' : String(form.condition?.target || '').trim(),
              threshold: Math.max(0, Number(form.condition?.threshold) || 0)
            }
          : null,
        retryCount: Math.max(0, Math.min(5, Number(form.retryCount) || 0)),
        retryDelay: Math.max(0, Math.min(60, Number(form.retryDelay) || 0)),
        notifyOnFail: form.notifyOnFail !== false,
        actions: form.steps
          .filter((step) => step.type !== 'none')
          .map((step) => {
            const action = { type: step.type, value: String(step.value ?? '').trim() }
            if (step.type === 'writeFile') action.content = String(step.content ?? '')
            if (step.type === 'command' && step.keepRunning) action.keepRunning = true
            if (step.type === 'wait') action.unit = step.unit === 'ms' ? 'ms' : 's'
            return action
          })
      }

      if (this.editingDiaryId) {
        const diary = this.diaries.find((item) => item.id === this.editingDiaryId)
        if (diary) {
          delete diary.action
          Object.assign(diary, payload)
          // 修改后恢复为未触发状态，避免已触发变灰的事件无法再次触发
          diary.enabled = true
          diary.lastTriggeredAt = ''
        }
      } else {
        this.diaries.push({
          id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
          enabled: true,
          lastTriggeredAt: '',
          ...payload
        })
      }

      this.persistEvents()
      this.diaryFormOpen = false
      this.editingDiaryId = null
    },
    async removeDiary(id) {
      const diary = this.diaries.find((item) => item.id === id)
      if (!diary) return
      const confirmed = await showDialog({
        title: '删除事件',
        message: `确定删除「${diary.title}」吗？删除后无法恢复。`,
        confirmText: '删除'
      })
      if (!confirmed) return
      this.diaries = this.diaries.filter((item) => item.id !== id)
      // 删除事件时一并清理该事件的触发记录，避免日志残留占用空间
      const nextLogs = this.diaryLogs.filter((log) => log.eventId !== id)
      this.diaryLogs = nextLogs
      this.persistEvents(nextLogs)
    },
    async clearEventLogs(eventId) {
      if (!eventId) return
      const confirmed = await showDialog({
        title: '清空触发记录',
        message: '确定清空该事件的全部触发记录吗？清空后无法恢复。',
        confirmText: '清空'
      })
      if (!confirmed) return
      const nextLogs = this.diaryLogs.filter((log) => log.eventId !== eventId)
      this.diaryLogs = nextLogs
      await this.persistEvents(nextLogs)
    },
    handleDiaryClick(diary) {
      if (!diary.enabled) return
      const mode = diary.triggerMode || 'time'
      if (mode !== 'click' && mode !== 'both') return
      // 点击触发交给主进程执行，保证与全局调度一致
      this.api?.triggerEvent?.(diary.id)
    },
    openEventDetail(diary) {
      this.$router.push({ name: 'eventDetail', params: { id: diary.id } })
    },
    closeEventDetail() {
      this.$router.push('/events')
    },
    editSelectedEvent() {
      if (this.selectedEvent) this.openDiaryForm(this.selectedEvent)
    },
    async triggerSelectedEvent() {
      if (!this.selectedEvent) return
      await this.api?.triggerEvent?.(this.selectedEvent.id, true)
    },
    async paletteAction(action, value) {
      this.settingsMessage = ''
      await this.updateSetting(action, value)
      this.settingsMessage = '设置已保存'
    },
    saveSmtp() {
      const config = {
        host: this.smtpForm.host.trim(),
        port: Number(this.smtpForm.port) || 465,
        user: this.smtpForm.user.trim(),
        pass: this.smtpForm.pass,
        to: this.smtpForm.to.trim(),
        secure: this.smtpForm.secure
      }
      localStorage.setItem(SMTP_STORAGE_KEY, JSON.stringify(config))
      this.api?.setSmtp?.(config)
      this.smtpOpen = false
    },
    playAudioFile(filePath, times) {
      const normalized = String(filePath).replace(/\\/g, '/')
      const url = normalized.startsWith('/') ? `file://${normalized}` : `file:///${normalized}`
      const audio = new Audio(url)
      let remaining = times

      const playNext = () => {
        if (remaining <= 0) return
        remaining -= 1
        audio.currentTime = 0
        audio.play().catch(() => {})
      }

      audio.addEventListener('ended', playNext)
      audio.addEventListener('error', () => {
        // 自定义音效不可用时回退到系统提示音
        this.api?.playDiarySound?.(times)
      })
      playNext()
    },
    async pickDiarySound() {
      const filePath = await this.api?.pickSoundFile?.()
      if (filePath) this.diaryForm.soundFile = filePath
    }
  }
}
</script>

<template>
  <div v-if="isUpdatePage" class="update-route-root">
    <router-view />
  </div>
  <div v-else-if="isMini" class="mini-route-root">
    <router-view />
  </div>
  <div v-else class="window" :class="{ 'cursor-hidden': cursorIdle }">
    <TitleBar
      v-if="!isFullscreen"
      :menus="menus"
      :active-menu="activeMenu"
      :current-menu="currentMenu"
      :show-i-only="isIOnly"
      :i-only-editing="iOnlyEditMode"
      :i-only-dirty="layoutDirty"
      :settings-active="$route.name === 'settings'"
      :is-maximized="isMaximized"
      @toggle-menu="toggleMenu"
      @run-action="runAction"
      @enter-ionly="toggleIOnlyEdit"
      @open-palette="openPalette"
      @open-settings="runAction('openSettings')"
      @minimize="api?.minimize()"
      @toggle-maximize="api?.toggleMaximize()"
      @close="api?.close()"
    />

    <transition name="page" mode="out-in">
      <main v-if="!isIOnly" :key="$route.fullPath" class="content" :class="{ 'content-fixed': $route.name === 'p2p' || $route.name === 'ai' }">
        <router-view v-slot="{ Component }">
          <component :is="Component" v-bind="viewProps" v-on="viewEvents" />
        </router-view>
      </main>

      <main v-else :key="$route.fullPath" class="content ionly-content">
        <router-view v-slot="{ Component }">
          <component :is="Component" v-bind="iOnlyProps" v-on="iOnlyEvents" />
        </router-view>
      </main>
    </transition>

    <HardwareInfoModal v-model:open="hardwareModalOpen" :groups="hardwareGroups" />

    <EventFormModal
      ref="eventFormModal"
      v-model:open="diaryFormOpen"
      :form="diaryForm"
      :editing="Boolean(editingDiaryId)"
      :event-id="editingDiaryId || ''"
      :events="diaries"
      :smtp-configured="smtpConfigured"
      @save="saveDiary"
      @pick-sound="pickDiarySound"
    />

    <DayEventsModal
      v-model:open="dayEventsOpen"
      :title="formatDayTitle(dayEventsDate)"
      :events="dayEvents"
      @add="openDayEventForm"
      @edit="editDayEvent"
    />

    <SmtpModal v-model:open="smtpOpen" :form="smtpForm" @save="saveSmtp" />

    <AboutModal v-model:open="aboutOpen" :info="info" />

    <CommandPaletteModal
      :open="paletteOpen"
      :events="diaries"
      :open-hotkey="appSettings.commandPanelHotkey"
      @close="paletteOpen = false"
      @run="handlePaletteRun"
    />

    <div v-if="monitorAlert" class="monitor-alert-toast" role="alert">
      <span class="monitor-alert-dot"></span>
      <div class="monitor-alert-body">
        <strong>阈值告警 · {{ monitorAlert.label }}</strong>
        <span>{{ monitorAlert.text }}</span>
      </div>
    </div>

    <AppDialog
      :model-value="dialog.visible"
      :title="dialog.title"
      :message="dialog.message"
      :confirm-text="dialog.confirmText"
      :cancel-text="dialog.cancelText"
      :auto-confirm="dialog.autoConfirm"
      :auto-action="dialog.autoAction"
      :auto-delay="dialog.autoDelay"
      @confirm="handleDialogConfirm"
      @cancel="handleDialogCancel"
    />

    <P2PAccessModal />
  </div>
</template>
