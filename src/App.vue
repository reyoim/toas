<script>
import TitleBar from './components/TitleBar.vue'
import HardwareInfoModal from './components/HardwareInfoModal.vue'
import EventFormModal from './components/EventFormModal.vue'
import DayEventsModal from './components/DayEventsModal.vue'
import SmtpModal from './components/SmtpModal.vue'
import AboutModal from './components/AboutModal.vue'
import { formatBytes, formatDuration, formatFrequencyMhz, formatTemperature, pad } from './utils/format'
import { eventOccursOnDate, getEventActions } from './utils/events'
import { dialogState, resolveDialog, showDialog } from './utils/dialog'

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
  { value: 'commands', label: '快捷命令' },
  { value: 'empty', label: '空白' }
]

// 同尺寸卡片共享可切换的内容模式
const COMPACT_MODES = ['clock', 'usage', 'memory', 'disk', 'network', 'uptime', 'todayEvents', 'host', 'gpu', 'nextEvent', 'version', 'cpuFrequency', 'cpuTemperature', 'gpuFrequency', 'gpuTemperature', 'commands', 'empty']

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
const SMALL_ONLY_MODES = ['memory', 'disk', 'network', 'uptime', 'todayEvents', 'host', 'gpu', 'nextEvent', 'version', 'cpuFrequency', 'cpuTemperature', 'gpuFrequency', 'gpuTemperature']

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
  components: { TitleBar, HardwareInfoModal, EventFormModal, DayEventsModal, SmtpModal, AboutModal },
  data() {
    return {
      count: 0,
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
        requireAdmin: false,
        autoFullscreenIOnly: false,
        hideCursorFullscreen: true,
        confirmLeaveServer: true,
        autoConnectServer: true,
        isAdmin: false,
        dataDir: '',
        defaultDataDir: '',
        layoutDir: '',
        defaultLayoutDir: ''
      },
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
        steps: [{ type: 'none', value: '' }]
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
      menus: [
        { name: '首页', action: 'openHome' },
        { name: '事件', action: 'openEvents' },
        { name: '服务器', action: 'openServer' },
        {
          name: '工具',
          items: [
            { label: '性能测试', action: 'openCpuTest' },
            { label: '电脑组装', action: 'openBuild' },
            { label: '硬件信息', action: 'openHardware' },
            { label: '实用工具', action: 'openTools' }
          ]
        },
        { name: '设置', action: 'openSettings' }
      ]
    }
  },
  computed: {
    api() {
      return window.electronAPI
    },
    isIOnly() {
      return this.$route.name === 'ionly'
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
      const name = this.$route.name
      if (name === 'ionly' || name === 'home') return '首页'
      if (name === 'events' || name === 'eventDetail') return '事件'
      if (name === 'server') return '服务器'
      if (['cpu', 'build', 'hardware', 'tools'].includes(name)) return '工具'
      if (name === 'settings') return '设置'
      return ''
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
      if (name === 'cpu') {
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
      if (name === 'cpu') {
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
        return { back: this.closeEventDetail, trigger: this.triggerSelectedEvent, edit: this.editSelectedEvent }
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
          'show-about': () => { this.aboutOpen = true }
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
  },
  async mounted() {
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

    this.info = await api.getSystemInfo()
    this.apiInfo = await api.getApiInfo()
    await this.refreshStatus()
    await this.loadEventsData()
    await this.loadSettingsData()
    // 首页即 IOnly 非全屏模式，启动时需要恢复上次使用的布局
    await this.loadLayouts()

    // 开启“开机自动进入全屏 IOnly”时，启动后直接进入全屏预览
    if (this.appSettings.autoFullscreenIOnly && this.isIOnly && !this.isFullscreen) {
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
    this.stopEventSoundListener = api.onEventSound?.((payload = {}) => {
      const times = Math.max(1, Math.min(20, Number(payload.count) || 1))
      if (payload.file) {
        this.playAudioFile(payload.file, times)
      } else {
        api.playDiarySound?.(times)
      }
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
        const mode = source[slot.key]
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
    async runAction(action) {
      this.activeMenu = ''
      const routes = {
        openHome: '/ionly',
        openCpuTest: '/cpu',
        openBuild: '/build',
        openEvents: '/events',
        openHardware: '/hardware',
        openServer: '/server',
        openTools: '/tools',
        openSettings: '/settings'
      }
      if (routes[action]) {
        const target = routes[action]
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
        this.$router.push(target)
        return
      }
      this.api?.[action]?.()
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
    // 首页 编辑/取消 按钮：切换显示/隐藏布局编辑控件，布局未保存时不允许退出编辑
    toggleIOnlyEdit() {
      this.activeMenu = ''
      if (this.iOnlyEditing && this.layoutDirty) return
      this.iOnlyEditing = !this.iOnlyEditing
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
      if (this.layoutDirty && !(await showDialog({ message: '当前布局有未保存的修改，切换后将丢失，是否继续？' }))) {
        event.target.value = this.currentLayoutFile
        return
      }
      await this.loadLayouts(name)
    },
    async saveLayout() {
      if (!this.api?.saveLayout) return
      const data = await this.api.saveLayout(this.currentLayoutFile, clone(this.layout))
      if (!data?.ok) {
        this.layoutMessage = data?.error || '保存失败'
        return
      }
      this.layoutFiles = Array.isArray(data.files) ? data.files : this.layoutFiles
      this.currentLayoutFile = data.current || this.currentLayoutFile
      this.layoutDirty = false
      this.layoutMessage = '布局已保存'
    },
    async createLayout() {
      if (!this.api?.createLayout) return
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
    },
    async importLayout() {
      if (!this.api?.importLayout) return
      const data = await this.api.importLayout()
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
    persistEvents() {
      const payload = clone(this.diaries)
      if (!this.api?.saveEvents) return
      Promise.resolve(this.api.saveEvents(payload))
        .then((result) => {
          if (!result?.ok) console.warn('[renderer] 保存事件返回失败')
        })
        .catch((error) => {
          console.warn(`[renderer] 保存事件异常：${error?.message || error}`)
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
        requireAdmin: Boolean(data.requireAdmin),
        autoFullscreenIOnly: Boolean(data.autoFullscreenIOnly),
        hideCursorFullscreen: data.hideCursorFullscreen !== false,
        confirmLeaveServer: data.confirmLeaveServer !== false,
        autoConnectServer: data.autoConnectServer !== false,
        isAdmin: Boolean(data.isAdmin),
        dataDir: data.dataDir || '',
        defaultDataDir: data.defaultDataDir || '',
        layoutDir: data.layoutDir || '',
        defaultLayoutDir: data.defaultLayoutDir || ''
      }
    },
    handleDialogConfirm() {
      resolveDialog(true)
    },
    handleDialogCancel() {
      resolveDialog(false)
    },
    async updateSetting(key, value, extra = {}) {      if (!this.api?.updateSettings) return
      const data = await this.api.updateSettings({ [key]: value, ...extra })
      if (!data) return
      this.applySettings(data)
      this.resetCursorIdle()
      if (key === 'dataDir') {
        this.settingsMessage = extra.moveFiles ? '数据目录已更新，旧 ryiod 文件已移动' : '数据目录已更新'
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
      const actions = getEventActions(diary).map((action) => ({
        type: action.type || 'none',
        value: action.value || '',
        keepRunning: Boolean(action.keepRunning)
      }))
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
        steps: actions.length ? actions : [{ type: 'none', value: '' }]
      })
      this.diaryFormOpen = true
    },
    saveDiary() {
      const form = this.diaryForm
      if (!form.title.trim()) return
      if (form.triggerMode !== 'click' && !form.time) return
      if (form.triggerMode !== 'click' && form.frequency === 'date' && !form.date) return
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
        actions: form.steps
          .filter((step) => step.type !== 'none')
          .map((step) => {
            const action = { type: step.type, value: String(step.value ?? '').trim() }
            if (step.type === 'command' && step.keepRunning) action.keepRunning = true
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
      this.persistEvents()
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
  <div class="window" :class="{ 'cursor-hidden': cursorIdle }">
    <TitleBar
      v-if="!isFullscreen"
      :menus="menus"
      :active-menu="activeMenu"
      :current-menu="currentMenu"
      :show-i-only="isIOnly"
      :i-only-editing="iOnlyEditMode"
      :i-only-dirty="layoutDirty"
      :is-maximized="isMaximized"
      @toggle-menu="toggleMenu"
      @run-action="runAction"
      @enter-ionly="toggleIOnlyEdit"
      @minimize="api?.minimize()"
      @toggle-maximize="api?.toggleMaximize()"
      @close="api?.close()"
    />

    <transition name="page" mode="out-in">
      <main v-if="!isIOnly" :key="$route.fullPath" class="content">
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
  </div>
</template>
