<script>
import { formatBytes, formatDuration, formatFrequencyMhz, formatTemperature, pad } from '../utils/format'
import { eventOccursOnDate, formatEventFrequency, formatTriggerMode } from '../utils/events'
import { serverSession, setServerConnected } from '../utils/serverSession'
import { actionTypeLabel, actionUnitLabel, normalizeAction } from '../utils/action'
import { showDialog } from '../utils/dialog'
import CommandField from './CommandField.vue'
import ActionInput from './ActionInput.vue'
import ActionRunner from './ActionRunner.vue'
import LogDetailModal from './LogDetailModal.vue'
import { applyCompletionLine, completionBadge, prefetchSshCompletion, requestSshCompletion } from '../utils/sshCompletion'
import HistoryTrendModal from './HistoryTrendModal.vue'

const METRIC_META = {
  cpuFrequency: { label: 'CPU 频率', unit: '频率', format: (v) => formatFrequencyMhz(v), color: '#2f6fed' },
  cpuTemperature: { label: 'CPU 温度', unit: '温度', format: (v) => formatTemperature(v), color: '#e0663a' },
  gpuFrequency: { label: 'GPU 频率', unit: '频率', format: (v) => formatFrequencyMhz(v), color: '#7c5cf0' },
  gpuTemperature: { label: 'GPU 温度', unit: '温度', format: (v) => formatTemperature(v), color: '#d1495b' }
}

const CALENDAR_WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日']

export default {
  name: 'IOnlyCard',
  components: { CommandField, ActionInput, ActionRunner, LogDetailModal, HistoryTrendModal },
  props: {
    slotKey: { type: String, required: true },
    mode: { type: String, default: 'empty' },
    size: { type: String, default: 'medium' },
    fullscreen: { type: Boolean, default: false },
    editMode: { type: Boolean, default: false },
    status: { type: Object, default: null },
    systemUptime: { type: Number, default: null },
    appUptime: { type: Number, default: null },
    diaries: { type: Array, default: () => [] },
    logs: { type: Array, default: () => [] },
    clockTime: { type: String, default: '' },
    clockDate: { type: String, default: '' },
    modeLabel: { type: Function, required: true },
    options: { type: Array, default: () => [] },
    commands: { type: Array, default: () => [] }
  },
  emits: [
    'update-mode',
    'update-commands',
    'show-hardware',
    'open-smtp',
    'add-event',
    'select-day',
    'edit-event',
    'remove-event',
    'click-event',
    'toggle-fullscreen'
  ],
  data() {
    const now = new Date()
    return {
      calendarYear: now.getFullYear(),
      calendarMonth: now.getMonth(),
      calendarWeekdays: CALENDAR_WEEKDAYS,
      shortCard: false,
      // 服务器卡片状态
      servers: [],
      defaultServerId: '',
      activeServerId: '',
      serverConfigOpen: false,
      serverForm: { id: '', name: '', host: '', port: 22, username: 'root', password: '', authType: 'password', privateKey: '', passphrase: '' },
      terminalText: '',
      sshSessionId: '',
      command: '',
      commandHistory: [],
      historyIndex: -1,
      completionOpen: false,
      completionItems: [],
      completionIndex: 0,
      completionBase: '',
      completionStart: 0,
      completionEnd: 0,
      completionPrefetchTimer: null,
      connecting: false,
      terminalEl: null,
      commandsOpen: false,
      commandDraft: [],
      commandsSnapshot: '',
      editingCommandIndex: null,
      editingCommand: { label: '', steps: [] },
      editorSnapshot: '',
      commandStepKeys: [],
      commandStepKeySeed: 0,
      draggingCommandStep: null,
      dragOverCommandStep: null,
      logDetailOpen: false,
      selectedLog: null,
      historySamples: [],
      historyOpen: false,
      speedHistory: [],
      usageHistory: [],
      killingPid: null,
      commandResult: null,
      commandResultTimer: null
    }
  },
  computed: {
    title() {
      return this.modeLabel(this.mode)
    },
    connected() {
      return serverSession.connected
    },
    statusMemory() {
      return this.status?.memory || null
    },
    statusStorage() {
      return this.status?.storage || null
    },
    storagePercent() {
      const storage = this.statusStorage
      if (!storage || !storage.total) return 0
      return Math.max(0, Math.min(100, Math.round((storage.used / storage.total) * 100)))
    },
    todayEvents() {
      const todayKey = this.dateKey(new Date())
      return this.diaries
        .filter((event) => event.triggerMode !== 'condition' && eventOccursOnDate(event, todayKey))
        .slice()
        .sort((a, b) => String(a.time).localeCompare(String(b.time)))
    },
    // 事件卡片展示全部事件：今日事件置顶，其余按时间排序，避免非今日事件“消失”
    cardEvents() {
      const today = this.dateKey(new Date())
      const weight = (event) => (eventOccursOnDate(event, today) ? 0 : 1)
      return this.diaries.slice().sort((a, b) => {
        const diff = weight(a) - weight(b)
        if (diff !== 0) return diff
        return String(a.time).localeCompare(String(b.time))
      })
    },
    sortedLogs() {
      return this.logs
        .slice()
        .sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')))
        .slice(0, 50)
    },
    metricMeta() {
      return METRIC_META[this.mode] || METRIC_META.cpuFrequency
    },
    isMetricMode() {
      return Boolean(METRIC_META[this.mode])
    },
    metricValue() {
      if (!this.status) return '—'
      return this.metricMeta.format(this.status[this.mode])
    },
    systemStats() {
      const s = this.status
      const mem = this.statusMemory
      if (!s) {
        return [
          { label: '主机名', value: '读取中…' },
          { label: '操作系统', value: '—' },
          { label: '内核版本', value: '—' },
          { label: '局域网 IP', value: '—' },
          { label: '系统运行', value: '—' },
          { label: '应用运行', value: '—' },
          { label: 'CPU 型号', value: '—' },
          { label: '逻辑核心', value: '—' },
          { label: 'GPU 型号', value: '—' },
          { label: '内存型号', value: '—' },
          { label: '可用内存', value: '—' },
          { label: '可用磁盘', value: '—' }
        ]
      }
      return [
        { label: '主机名', value: s.hostname || '—' },
        { label: '操作系统', value: s.platform || '—' },
        { label: '内核版本', value: s.kernel || '—' },
        { label: '局域网 IP', value: s.ip || '—' },
        { label: '系统运行', value: formatDuration(this.systemUptime) },
        { label: '应用运行', value: formatDuration(this.appUptime) },
        { label: 'CPU 型号', value: s.cpuModel || '—' },
        { label: '逻辑核心', value: s.cpuCores ? `${s.cpuCores} 核` : '—' },
        { label: 'GPU 型号', value: s.gpu || '—' },
        { label: '内存型号', value: s.memoryModel || '—' },
        { label: '可用内存', value: mem ? formatBytes(mem.free) : '—' },
        { label: '可用磁盘', value: this.statusStorage ? formatBytes(this.statusStorage.free) : '—' }
      ]
    },
    // 全屏时系统卡片额外展示一行信息，避免大卡片留白过多
    systemDisplayStats() {
      if (!this.fullscreen) return this.systemStats
      const display = this.status?.display
      const resolution = display
        ? `${display.width}×${display.height}${display.refreshRate ? ` @${display.refreshRate}Hz` : ''}`
        : '—'
      return [
        ...this.systemStats,
        { label: '屏幕分辨率', value: resolution },
        { label: '内存总量', value: this.statusMemory ? formatBytes(this.statusMemory.total) : '—' }
      ]
    },
    // 快捷命令卡片固定提供四个动作按钮，每个按钮支持分步执行
    commandButtons() {
      const list = Array.isArray(this.commands) ? this.commands : []
      return Array.from({ length: 4 }, (_, index) => {
        const item = list[index] && typeof list[index] === 'object' ? list[index] : {}
        let steps = Array.isArray(item.steps) ? item.steps.map((step) => normalizeAction(step)) : []
        if (!steps.length) {
          const single = normalizeAction(item)
          steps = single.type !== 'none' || single.value ? [single] : []
        }
        return {
          label: String(item.label || ''),
          steps
        }
      })
    },
    // CPU / 内存使用率固定保留在系统卡片底部，避免因高度不足被挤出可视区域
    systemUsage() {
      const cpu = this.status ? Math.max(0, Math.min(100, Number(this.status.cpuUsage) || 0)) : 0
      const mem = this.statusMemory
      const memUsage = mem ? Math.max(0, Math.min(100, Number(mem.usage) || 0)) : 0
      return [
        {
          key: 'cpu',
          label: 'CPU 使用率',
          percent: cpu,
          text: this.status ? `${cpu}%` : '—',
          detail: this.status ? `${this.status.cpuCores || 0} 线程` : '读取中…'
        },
        {
          key: 'memory',
          label: '内存使用率',
          percent: memUsage,
          text: mem ? `${memUsage}%` : '—',
          detail: mem ? `${formatBytes(mem.used)} / ${formatBytes(mem.total)}` : '读取中…'
        }
      ]
    },
    calendarCells() {
      const year = this.calendarYear
      const month = this.calendarMonth
      const first = new Date(year, month, 1)
      const offset = (first.getDay() + 6) % 7
      const daysInMonth = new Date(year, month + 1, 0).getDate()
      const previousDays = new Date(year, month, 0).getDate()
      const cells = []
      const today = this.dateKey(new Date())

      for (let i = offset - 1; i >= 0; i -= 1) {
        const day = previousDays - i
        const date = new Date(year, month - 1, day)
        cells.push({ day, other: true, key: this.dateKey(date), today: false, count: 0 })
      }
      for (let day = 1; day <= daysInMonth; day += 1) {
        const date = new Date(year, month, day)
        const key = this.dateKey(date)
        const count = this.diaries.filter((event) => event.triggerMode !== 'condition' && eventOccursOnDate(event, key)).length
        cells.push({ day, other: false, key, today: key === today, count })
      }
      let nextDay = 1
      // 只补足到完整周，避免 31 天的月份也多出一整行空白日期
      const total = Math.ceil(cells.length / 7) * 7
      while (cells.length < total) {
        const date = new Date(year, month + 1, nextDay)
        cells.push({ day: nextDay, other: true, key: this.dateKey(date), today: false, count: 0 })
        nextDay += 1
      }
      return cells
    },
    calendarTitle() {
      return `${this.calendarYear} 年 ${this.calendarMonth + 1} 月`
    },
    hardwareCharts() {
      return [
        { key: 'cpuFrequency', label: 'CPU 频率', value: this.status ? formatFrequencyMhz(this.status.cpuFrequency) : '—', color: '#2f6fed' },
        { key: 'cpuTemperature', label: 'CPU 温度', value: this.status ? formatTemperature(this.status.cpuTemperature) : '—', color: '#e0663a' },
        { key: 'gpuFrequency', label: 'GPU 频率', value: this.status ? formatFrequencyMhz(this.status.gpuFrequency) : '—', color: '#7c5cf0' },
        { key: 'gpuTemperature', label: 'GPU 温度', value: this.status ? formatTemperature(this.status.gpuTemperature) : '—', color: '#d1495b' }
      ]
    },
    hostInfo() {
      const status = this.status
      return {
        hostname: status?.hostname || '读取中…',
        ip: status?.ip || '—',
        platform: status?.platform || '—',
        cores: status?.cpuCores ? `${status.cpuCores} 线程` : '—'
      }
    },
    gpuInfo() {
      const status = this.status
      return {
        model: status?.gpu || '未检测到独立显卡',
        freq: status ? formatFrequencyMhz(status.gpuFrequency) : '—',
        temp: status ? formatTemperature(status.gpuTemperature) : '—'
      }
    },
    networkSpeed() {
      const speed = this.status?.networkSpeed || {}
      return {
        down: Math.max(0, Number(speed.down) || 0),
        up: Math.max(0, Number(speed.up) || 0)
      }
    },
    processList() {
      const list = Array.isArray(this.status?.processes) ? this.status.processes : []
      return list.slice(0, 5)
    },
    batteryInfo() {
      const battery = this.status?.battery
      if (!battery) return null
      const codes = {
        1: '电池供电中',
        2: '已连接电源',
        3: '已充满',
        4: '电量偏低',
        5: '电量严重不足',
        6: '正在充电',
        7: '正在充电',
        8: '正在充电',
        9: '未知状态',
        10: '未知状态',
        11: '部分充电'
      }
      return {
        percent: Math.max(0, Math.min(100, Number(battery.percent) || 0)),
        charging: Boolean(battery.charging),
        statusText: codes[Number(battery.status)] || '电池状态未知',
        fan: this.status?.fanSpeed ? `${this.status.fanSpeed} RPM` : '—'
      }
    },
    usageItems() {
      const status = this.status
      const cpu = status ? Math.max(0, Math.min(100, Number(status.cpuUsage) || 0)) : 0
      const mem = this.statusMemory
      const memUsage = mem ? Math.max(0, Math.min(100, Number(mem.usage) || 0)) : 0
      const storage = this.statusStorage
      const samples = this.usageHistory
      const buildTrend = (key) => {
        const values = samples.map((item) => item[key]).filter((value) => Number.isFinite(value))
        if (values.length < 2) return { points: '', area: '', peak: '—' }
        const coords = values.map((value, index) => {
          const x = (index / (values.length - 1)) * 100
          const y = 34 - (Math.max(0, Math.min(100, value)) / 100) * 28
          return `${x.toFixed(1)},${y.toFixed(1)}`
        })
        return {
          points: coords.join(' '),
          area: `0,36 ${coords.join(' ')} 100,36`,
          peak: `${Math.round(Math.max(...values))}%`
        }
      }
      const driveCount = Array.isArray(storage?.drives) ? storage.drives.length : 0
      return [
        {
          key: 'cpu',
          label: 'CPU 使用率',
          shortLabel: 'CPU',
          color: '#2f6fed',
          percent: cpu,
          text: status ? `${cpu}%` : '—',
          detail: status ? `${status.cpuCores || 0} 线程 · ${formatFrequencyMhz(status.cpuFrequency)}` : '读取中…',
          ...buildTrend('cpu')
        },
        {
          key: 'memory',
          label: '内存使用率',
          shortLabel: '内存',
          color: '#16a34a',
          percent: memUsage,
          text: mem ? `${memUsage}%` : '—',
          detail: mem ? `${formatBytes(mem.used)} / ${formatBytes(mem.total)}` : '读取中…',
          ...buildTrend('memory')
        },
        {
          key: 'disk',
          label: '磁盘使用率',
          shortLabel: '磁盘',
          color: '#f59e0b',
          percent: this.storagePercent,
          text: storage ? `${this.storagePercent}%` : '—',
          detail: storage
            ? `${formatBytes(storage.used)} / ${formatBytes(storage.total)}${driveCount ? ` · ${driveCount} 个分区` : ''}`
            : '读取中…',
          ...buildTrend('disk')
        }
      ]
    },
    speedChart() {
      const list = this.speedHistory
      if (!list.length) return null
      const max = Math.max(1, ...list.map((item) => Math.max(item.down, item.up)))
      const build = (key) => {
        const coords = list.map((item, index) => {
          const x = list.length > 1 ? (index / (list.length - 1)) * 100 : 100
          const y = 34 - (item[key] / max) * 28
          return `${x.toFixed(1)},${Math.max(5, Math.min(35, y)).toFixed(1)}`
        })
        return { points: coords.join(' '), area: `0,36 ${coords.join(' ')} 100,36` }
      }
      return {
        down: build('down'),
        up: build('up'),
        maxDown: Math.max(...list.map((item) => item.down)),
        maxUp: Math.max(...list.map((item) => item.up)),
        count: list.length
      }
    },
    cpuInfo() {
      const status = this.status
      const usage = status ? Math.max(0, Math.min(100, Number(status.cpuUsage) || 0)) : 0
      return {
        model: status?.cpuModel || '读取中…',
        cores: Number(status?.cpuCores) || 0,
        usage,
        frequency: status ? formatFrequencyMhz(status.cpuFrequency) : '—',
        temperature: status ? formatTemperature(status.cpuTemperature) : '—'
      }
    },
    thermalInfo() {
      const status = this.status
      const cpu = Number(status?.cpuTemperature)
      const gpu = Number(status?.gpuTemperature)
      return {
        cpuValue: Number.isFinite(cpu) && cpu > 0 ? cpu : null,
        cpuText: status ? formatTemperature(status.cpuTemperature) : '—',
        gpuValue: Number.isFinite(gpu) && gpu > 0 ? gpu : null,
        gpuText: status ? formatTemperature(status.gpuTemperature) : '—',
        fan: status?.fanSpeed ? `${status.fanSpeed} RPM` : '—'
      }
    },
    driveList() {
      const drives = Array.isArray(this.statusStorage?.drives) ? this.statusStorage.drives : []
      return drives.map((drive) => {
        const total = Math.max(0, Number(drive.total) || 0)
        const free = Math.max(0, Number(drive.free) || 0)
        const used = Math.max(0, total - free)
        return {
          name: drive.name || '磁盘',
          total,
          free,
          used,
          percent: total ? Math.max(0, Math.min(100, Math.round((used / total) * 100))) : 0
        }
      })
    },
    eventStats() {
      const list = Array.isArray(this.diaries) ? this.diaries : []
      const enabled = list.filter((event) => event.enabled).length
      const condition = list.filter((event) => event.triggerMode === 'condition').length
      const click = list.filter((event) => event.triggerMode === 'click' || event.triggerMode === 'both').length
      return {
        total: list.length,
        enabled,
        disabled: list.length - enabled,
        today: this.todayEvents.length,
        scheduled: Math.max(0, list.length - condition - click),
        click,
        condition
      }
    },
    historyPreview() {
      const cutoff = Date.now() - 24 * 60 * 60 * 1000
      const list = this.historySamples
        .filter((item) => Number(item?.t) >= cutoff && Number.isFinite(Number(item?.cpuUsage)))
        .sort((a, b) => Number(a.t) - Number(b.t))
      if (!list.length) return null
      const values = list.map((item) => Math.max(0, Math.min(100, Number(item.cpuUsage))))
      const coords = values.map((value, index) => {
        const x = values.length > 1 ? (index / (values.length - 1)) * 100 : 50
        const y = 35 - (value / 100) * 30
        return `${x.toFixed(1)},${y.toFixed(1)}`
      })
      const average = values.reduce((sum, value) => sum + value, 0) / values.length
      return {
        points: coords.join(' '),
        area: `0,36 ${coords.join(' ')} 100,36`,
        avg: Math.round(average),
        max: Math.round(Math.max(...values)),
        count: values.length
      }
    },
    historyMetrics() {
      const cutoff = Date.now() - 24 * 60 * 60 * 1000
      const samples = (Array.isArray(this.historySamples) ? this.historySamples : [])
        .filter((item) => item && Number(item.t) >= cutoff)
        .sort((a, b) => Number(a.t) - Number(b.t))
      const defs = [
        { key: 'cpuUsage', label: 'CPU 使用率', color: '#2f6fed', unit: '%', round: 0, positiveOnly: false },
        { key: 'memoryUsage', label: '内存使用率', color: '#16a34a', unit: '%', round: 0, positiveOnly: false },
        { key: 'cpuTemperature', label: 'CPU 温度', color: '#e0663a', unit: '°C', round: 1, positiveOnly: true },
        { key: 'gpuTemperature', label: 'GPU 温度', color: '#d1495b', unit: '°C', round: 1, positiveOnly: true }
      ]
      return defs.map((def) => {
        const values = samples
          .map((item) => Number(item[def.key]))
          .filter((value) => Number.isFinite(value) && (!def.positiveOnly || value > 0))
        if (!values.length) {
          return { ...def, hasData: false, value: '—', avg: '—', max: '—', points: '', area: '' }
        }
        const format = (value) => (def.round ? `${value.toFixed(1)} ${def.unit}` : `${Math.round(value)}${def.unit}`)
        const min = Math.min(...values)
        const max = Math.max(...values)
        const span = max - min || 1
        const coords = values.map((value, index) => {
          const x = values.length > 1 ? (index / (values.length - 1)) * 100 : 50
          const y = 34 - ((value - min) / span) * 28
          return `${x.toFixed(1)},${y.toFixed(1)}`
        })
        const avg = values.reduce((sum, value) => sum + value, 0) / values.length
        return {
          ...def,
          hasData: true,
          value: format(values[values.length - 1]),
          avg: format(avg),
          max: format(max),
          points: coords.join(' '),
          area: `0,36 ${coords.join(' ')} 100,36`
        }
      })
    },
    hasHistoryData() {
      return this.historyMetrics.some((item) => item.hasData)
    },
    // 下一事件：在最近 8 天内查找尚未到达的定时触发事件
    nextEventInfo() {
      // 引用时钟文本，使倒计时随每秒刷新重新计算
      void this.clockTime
      const now = new Date()
      let next = null
      this.diaries.forEach((event) => {
        if (!event.enabled || event.triggerMode === 'click' || event.triggerMode === 'condition') return
        const time = String(event.time || '')
        if (!/^\d{1,2}:\d{2}/.test(time)) return
        const [hour, minute, second = 0] = time.split(':').map(Number)
        for (let offset = 0; offset < 8; offset += 1) {
          const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset)
          if (!eventOccursOnDate(event, this.dateKey(day))) continue
          const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute, second)
          if (at.getTime() <= now.getTime()) continue
          if (!next || at < next.at) next = { event, at }
          break
        }
      })
      if (!next) return null

      const total = Math.floor((next.at.getTime() - now.getTime()) / 1000)
      const hours = Math.floor(total / 3600)
      const minutes = Math.floor((total % 3600) / 60)
      const seconds = total % 60
      const sameDay = next.at.getFullYear() === now.getFullYear()
        && next.at.getMonth() === now.getMonth()
        && next.at.getDate() === now.getDate()
      const dateText = sameDay ? '今天' : `${pad(next.at.getMonth() + 1)}-${pad(next.at.getDate())}`
      return {
        title: next.event.title || '未命名事件',
        when: `${dateText} ${pad(next.at.getHours())}:${pad(next.at.getMinutes())}`,
        countdown: `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`
      }
    }
  },
  watch: {
    mode: {
      handler(value) {
        if (value === 'server') this.loadServerConfig()
        if (value === 'history') this.loadHistory()
      },
      immediate: true
    },
    terminalText() {
      this.scrollTerminalToEnd()
    },
    networkSpeed(value) {
      if (!value) return
      const down = Math.max(0, Number(value.down) || 0)
      const up = Math.max(0, Number(value.up) || 0)
      this.speedHistory.push({ down, up })
      if (this.speedHistory.length > 60) {
        this.speedHistory.splice(0, this.speedHistory.length - 60)
      }
    },
    status(value) {
      if (!value) return
      const cpu = Math.max(0, Math.min(100, Number(value.cpuUsage) || 0))
      const memory = value.memory ? Math.max(0, Math.min(100, Number(value.memory.usage) || 0)) : null
      const storage = value.storage
      const disk = storage && storage.total
        ? Math.max(0, Math.min(100, Math.round((storage.used / storage.total) * 100)))
        : null
      this.usageHistory.push({ cpu, memory, disk })
      if (this.usageHistory.length > 60) {
        this.usageHistory.splice(0, this.usageHistory.length - 60)
      }
    }
  },
  mounted() {
    this.api = window.electronAPI
    this.stopSshOutput = this.api?.onSshOutput?.((payload) => {
      if (payload && typeof payload === 'object') {
        if (this.sshSessionId && payload.sessionId !== this.sshSessionId) return
        this.appendTerminal(payload.data)
      } else {
        this.appendTerminal(payload)
      }
    })
    this.stopSshClosed = this.api?.onSshClosed?.((payload) => {
      const sessionId = payload && typeof payload === 'object' ? payload.sessionId : ''
      if (sessionId && this.sshSessionId && sessionId !== this.sshSessionId) return
      this.sshSessionId = ''
      setServerConnected(false)
      this.appendTerminal('\n[连接已关闭]\n')
    })
    this.resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (entry) this.shortCard = entry.contentRect.height < 320
    })
    this.resizeObserver.observe(this.$refs.root)
    this.loadCommandHistory()
    if (this.mode === 'server') this.loadServerConfig()
    if (this.mode === 'history') this.loadHistory()
    this.historyTimer = setInterval(() => {
      if (this.mode === 'history') this.loadHistory()
    }, 60000)
  },
  beforeUnmount() {
    this.stopSshOutput?.()
    this.stopSshClosed?.()
    this.resizeObserver?.disconnect()
    if (this.commandResultTimer) clearTimeout(this.commandResultTimer)
    if (this.historyTimer) clearInterval(this.historyTimer)
    if (this.completionPrefetchTimer) {
      clearTimeout(this.completionPrefetchTimer)
      this.completionPrefetchTimer = null
    }
  },
  methods: {
    pad,
    formatBytes,
    formatDuration,
    formatFrequencyMhz,
    formatTemperature,
    formatEventFrequency,
    dateKey(date) {
      return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
    },
    isToday(event) {
      return eventOccursOnDate(event, this.dateKey(new Date()))
    },
    formatSpeed(bytes) {
      const value = Math.max(0, Number(bytes) || 0)
      if (value < 1024) return `${Math.round(value)} B/s`
      if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB/s`
      return `${(value / 1024 / 1024).toFixed(2)} MB/s`
    },
    tempLevel(value) {
      if (!Number.isFinite(value)) return ''
      if (value >= 80) return 'hot'
      if (value >= 65) return 'warm'
      return 'cool'
    },
    async loadHistory() {
      try {
        const list = await this.api?.getHistory?.()
        this.historySamples = Array.isArray(list) ? list : []
      } catch {
        this.historySamples = []
      }
    },
    openHistory() {
      this.loadHistory()
      this.historyOpen = true
    },
    async killProcess(proc) {
      if (!proc || this.killingPid) return
      const confirmed = await showDialog({
        title: '结束进程',
        message: `确定结束进程 ${proc.name}（PID ${proc.pid}）吗？未保存的数据可能会丢失。`,
        confirmText: '结束进程',
        cancelText: '取消'
      })
      if (!confirmed) return
      this.killingPid = proc.pid
      try {
        const result = await this.api?.killProcess?.(proc.pid)
        if (!result?.ok) {
          await showDialog({
            title: '结束进程失败',
            message: result?.error || '无法结束该进程，可能需要管理员权限',
            confirmText: '知道了',
            cancelText: '取消'
          })
        }
      } finally {
        this.killingPid = null
      }
    },
    eventDateLabel(event) {
      if (!event) return ''
      if (event.frequency === 'date' || event.frequency === 'once') return event.date || '未指定日期'
      return formatEventFrequency(event)
    },
    triggerLabel(event) {
      return formatTriggerMode(event?.triggerMode)
    },
    formatLogTime(value) {
      const text = String(value || '')
      if (!text) return '—'
      const today = this.dateKey(new Date())
      return text.startsWith(today) ? text.slice(11) : text.slice(5, 16)
    },
    changeMode(event) {
      this.$emit('update-mode', this.slotKey, event.target.value)
    },
    // ---------- 折线图 ----------
    chartPoints(key, viewWidth = 100, viewHeight = 36) {
      const list = Array.isArray(this.status?.history?.[key]) ? this.status.history[key] : []
      const values = list.map((item) => (Number.isFinite(item) ? item : null))
      const valid = values.filter((item) => item !== null)
      if (!valid.length) return ''
      const min = Math.min(...valid)
      const max = Math.max(...valid)
      const span = max - min || 1
      let last = min

      return values
        .map((value, index) => {
          if (value !== null) last = value
          const x = values.length > 1 ? (index / (values.length - 1)) * viewWidth : viewWidth
          const y = viewHeight - 3 - ((last - min) / span) * (viewHeight - 6)
          return `${x.toFixed(2)},${y.toFixed(2)}`
        })
        .join(' ')
    },
    chartAreaPoints(key) {
      const line = this.chartPoints(key)
      if (!line) return ''
      return `0,36 ${line} 100,36`
    },
    // ---------- 日历 ----------
    calendarPrev() {
      if (this.calendarMonth === 0) {
        this.calendarMonth = 11
        this.calendarYear -= 1
      } else {
        this.calendarMonth -= 1
      }
    },
    calendarNext() {
      if (this.calendarMonth === 11) {
        this.calendarMonth = 0
        this.calendarYear += 1
      } else {
        this.calendarMonth += 1
      }
    },
    calendarToday() {
      const now = new Date()
      this.calendarYear = now.getFullYear()
      this.calendarMonth = now.getMonth()
    },
    onDayClick(cell) {
      this.$emit('select-day', cell.key)
    },
    // ---------- 事件 ----------
    onEventClick(event) {
      this.$emit('click-event', event)
    },
    openLogDetail(log) {
      if (!log) return
      this.selectedLog = log
      this.logDetailOpen = true
    },
    // ---------- 快捷命令 ----------
    openCommandsConfig() {
      this.commandDraft = this.commandButtons.map((item) => ({
        label: item.label,
        steps: item.steps.length ? item.steps.map((step) => ({ ...step })) : [{ type: 'command', value: '', content: '', keepRunning: false, unit: 's' }]
      }))
      this.commandsSnapshot = JSON.stringify(this.commandDraft)
      this.editingCommandIndex = null
      this.commandsOpen = true
    },
    isCommandsDirty() {
      return JSON.stringify(this.commandDraft) !== this.commandsSnapshot
    },
    async cancelCommandsConfig() {
      if (this.isCommandsDirty()) {
        const confirmed = await showDialog({
          title: '未保存的快捷动作',
          message: '快捷动作设置有未保存的修改，确定放弃并关闭吗？',
          confirmText: '放弃修改',
          cancelText: '取消'
        })
        if (!confirmed) return
      }
      this.commandDraft = []
      this.editingCommandIndex = null
      this.commandsOpen = false
    },
    commandSummary(item) {
      const steps = Array.isArray(item.steps) ? item.steps : []
      const active = steps.filter((step) => step.type !== 'none' && (String(step.value || '').trim() || step.type === 'wait'))
      if (!active.length) return '未设置动作'
      if (active.length === 1) {
        const step = active[0]
        const value = step.type === 'wait' ? `${step.value || '—'} ${actionUnitLabel(step.unit)}` : step.value || '—'
        return `${actionTypeLabel(step.type)}：${value}`
      }
      return `分步执行 · ${active.length} 步`
    },
    nextCommandStepKey() {
      this.commandStepKeySeed += 1
      return `command-step-${this.commandStepKeySeed}`
    },
    openCommandEditor(index) {
      const item = this.commandDraft[index]
      if (!item) return
      this.editingCommandIndex = index
      this.editingCommand = {
        label: item.label,
        steps: item.steps.length ? item.steps.map((step) => ({ ...step })) : [{ type: 'command', value: '', content: '', keepRunning: false, unit: 's' }]
      }
      // 为步骤生成稳定 key，拖拽排序后复用组件时保持输入值正确
      this.commandStepKeys = this.editingCommand.steps.map(() => this.nextCommandStepKey())
      this.draggingCommandStep = null
      this.dragOverCommandStep = null
      this.editorSnapshot = JSON.stringify(this.editingCommand)
    },
    async closeCommandEditor() {
      if (JSON.stringify(this.editingCommand) !== this.editorSnapshot) {
        const confirmed = await showDialog({
          title: '未保存的修改',
          message: `按钮 ${this.editingCommandIndex + 1} 的配置尚未保存，确定放弃并返回吗？`,
          confirmText: '放弃修改',
          cancelText: '取消'
        })
        if (!confirmed) return
      }
      this.editingCommandIndex = null
    },
    addCommandStep() {
      if (!Array.isArray(this.editingCommand.steps)) this.editingCommand.steps = []
      this.editingCommand.steps.push({ type: 'command', value: '', keepRunning: false, unit: 's' })
      this.commandStepKeys.push(this.nextCommandStepKey())
    },
    async removeCommandStep(index) {
      if (!Array.isArray(this.editingCommand.steps) || this.editingCommand.steps.length <= 1) return
      const step = this.editingCommand.steps[index]
      const action = normalizeAction(step)
      const confirmed = await showDialog({
        title: '删除步骤',
        message: `确定删除第 ${index + 1} 步（${actionTypeLabel(action.type)}）吗？`,
        confirmText: '删除',
        cancelText: '取消'
      })
      if (!confirmed) return
      this.editingCommand.steps.splice(index, 1)
      if (Array.isArray(this.commandStepKeys)) this.commandStepKeys.splice(index, 1)
    },
    onCommandStepDragStart(index, event) {
      if (!Array.isArray(this.editingCommand.steps) || this.editingCommand.steps.length <= 1) return
      this.draggingCommandStep = index
      this.dragOverCommandStep = index
      if (event?.dataTransfer) {
        event.dataTransfer.effectAllowed = 'move'
        try {
          event.dataTransfer.setData('text/plain', String(index))
        } catch {
          // 某些环境禁止写入拖拽数据时忽略，仍使用内部索引排序
        }
      }
    },
    onCommandStepDragOver(index, event) {
      if (this.draggingCommandStep === null) return
      event.preventDefault()
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
      this.dragOverCommandStep = index
    },
    onCommandStepDrop(index, event) {
      event.preventDefault()
      this.moveCommandStep(index)
    },
    onCommandStepDragEnd() {
      this.draggingCommandStep = null
      this.dragOverCommandStep = null
    },
    moveCommandStep(targetIndex) {
      const fromIndex = this.draggingCommandStep
      this.draggingCommandStep = null
      this.dragOverCommandStep = null
      const steps = this.editingCommand.steps
      if (!Array.isArray(steps) || fromIndex === null || fromIndex === targetIndex) return
      if (fromIndex < 0 || fromIndex >= steps.length) return
      const [moved] = steps.splice(fromIndex, 1)
      const insertAt = Math.max(0, Math.min(steps.length, targetIndex))
      steps.splice(insertAt, 0, moved)
      if (Array.isArray(this.commandStepKeys) && this.commandStepKeys.length === steps.length) {
        const [movedKey] = this.commandStepKeys.splice(fromIndex, 1)
        this.commandStepKeys.splice(insertAt, 0, movedKey)
      }
    },
    saveCommandEditor() {
      const index = this.editingCommandIndex
      if (index === null) return
      const item = this.commandDraft[index]
      if (!item) return
      item.label = String(this.editingCommand.label || '').trim().slice(0, 20)
      item.steps = (Array.isArray(this.editingCommand.steps) ? this.editingCommand.steps : []).map((step) => {
        const action = normalizeAction(step)
        return { type: action.type, value: action.value.slice(0, 500), content: (action.content || '').slice(0, 4000), keepRunning: action.keepRunning, unit: action.unit }
      })
      this.editingCommandIndex = null
    },
    saveCommands() {
      const normalized = this.commandDraft.map((item) => ({
        label: String(item.label || '').trim().slice(0, 20),
        steps: (Array.isArray(item.steps) ? item.steps : []).map((step) => {
          const action = normalizeAction(step)
          return {
            type: action.type,
            value: action.value.slice(0, 500),
            content: (action.content || '').slice(0, 4000),
            keepRunning: action.keepRunning,
            unit: action.unit
          }
        })
      }))
      this.$emit('update-commands', this.slotKey, normalized)
      this.commandsOpen = false
      this.editingCommandIndex = null
    },
    showCommandResult(result) {
      this.commandResult = result
      if (this.commandResultTimer) clearTimeout(this.commandResultTimer)
      this.commandResultTimer = setTimeout(() => {
        this.commandResult = null
        this.commandResultTimer = null
      }, 4000)
    },
    // ---------- 服务器 ----------
    async loadServerConfig() {
      if (!this.api?.getServerConfig) return
      const state = await this.api.getServerConfig()
      this.servers = Array.isArray(state?.servers) ? state.servers : []
      this.defaultServerId = state?.defaultId || ''
      if (!this.activeServerId || !this.servers.some((item) => item.id === this.activeServerId)) {
        this.activeServerId = this.defaultServerId || this.servers[0]?.id || ''
      }
      const current = this.servers.find((item) => item.id === this.activeServerId)
      if (current) this.serverForm = { ...current }
    },
    async loadCommandHistory() {
      if (!this.api?.getCommandHistory) return
      const list = await this.api.getCommandHistory()
      this.commandHistory = Array.isArray(list) ? list : []
    },
    selectServer(event) {
      this.activeServerId = event.target.value
      const current = this.servers.find((item) => item.id === this.activeServerId)
      if (current) this.serverForm = { ...current }
    },
    openServerConfig() {
      this.serverConfigOpen = !this.serverConfigOpen
      if (this.serverConfigOpen) {
        const current = this.servers.find((item) => item.id === this.activeServerId)
        this.serverForm = current
        ? { authType: 'password', privateKey: '', passphrase: '', ...current }
        : { id: '', name: '', host: '', port: 22, username: 'root', password: '', authType: 'password', privateKey: '', passphrase: '' }
      }
    },
    async saveServerConfig() {
      if (!this.serverForm.host.trim()) {
        this.appendTerminal('[请填写服务器地址]\n')
        return
      }
      if (this.serverForm.authType === 'key' && !String(this.serverForm.privateKey || '').trim()) {
        this.appendTerminal('[请填写私钥内容]\n')
        return
      }
      const plain = JSON.parse(JSON.stringify(this.serverForm))
      const result = await this.api?.saveServerConfig?.({
        ...plain,
        port: Number(plain.port) || 22
      })
      if (!result?.ok) {
        this.appendTerminal(`[保存失败] ${result?.error || '未知错误'}\n`)
        return
      }
      this.activeServerId = result.savedId || this.serverForm.id
      this.serverConfigOpen = false
      await this.loadServerConfig()
    },
    async connectServer() {
      if (this.connected || this.connecting) return
      const current = this.servers.find((item) => item.id === this.activeServerId) || this.serverForm
      if (!current?.host) {
        this.serverConfigOpen = true
        this.appendTerminal('[请先配置服务器地址]\n')
        return
      }
      this.connecting = true
      this.appendTerminal(`[正在连接 ${current.host}:${current.port || 22}…]\n`)
      const result = await this.api?.sshConnect?.({
        sessionId: this.sshSessionId || `ionly-${Date.now()}`,
        id: current.id,
        name: current.name,
        host: current.host,
        port: Number(current.port) || 22,
        username: current.username || 'root',
        password: current.password || '',
        authType: current.authType || 'password',
        privateKey: current.privateKey || '',
        passphrase: current.passphrase || ''
      })
      this.connecting = false
      if (result?.ok) {
        this.sshSessionId = result.sessionId || this.sshSessionId
        setServerConnected(true)
        this.appendTerminal('[连接成功]\n')
      } else {
        setServerConnected(false)
        this.appendTerminal(`[连接失败] ${result?.error || '未知错误'}\n`)
      }
    },
    async disconnectServer() {
      this.closeCompletion()
      await this.api?.sshDisconnect?.(this.sshSessionId)
      this.sshSessionId = ''
      setServerConnected(false)
      this.appendTerminal('\n[已断开连接]\n')
    },
    appendTerminal(text) {
      const value = String(text || '')
      if (!value) return
      this.terminalText += value
      if (this.terminalText.length > 120000) {
        this.terminalText = this.terminalText.slice(-100000)
      }
    },
    scrollTerminalToEnd() {
      this.$nextTick(() => {
        const el = this.$refs.terminal
        if (el) el.scrollTop = el.scrollHeight
      })
    },
    async sendCommand() {
      const command = this.command
      if (!command.trim()) return
      if (!this.connected) {
        this.appendTerminal('[尚未连接服务器]\n')
        return
      }
      this.closeCompletion()
      const result = await this.api?.sshExec?.(this.sshSessionId, command)
      if (!result?.ok) {
        this.appendTerminal(`[发送失败] ${result?.error || '未知错误'}\n`)
        return
      }
      this.command = ''
      this.historyIndex = -1
      if (!this.commandHistory.length || this.commandHistory[this.commandHistory.length - 1] !== command) {
        this.commandHistory.push(command)
      }
      await this.api?.addCommandHistory?.(command)
    },
    closeCompletion() {
      this.completionOpen = false
      this.completionItems = []
      this.completionIndex = 0
      this.completionBase = ''
      this.completionStart = 0
      this.completionEnd = 0
      if (this.completionPrefetchTimer) {
        clearTimeout(this.completionPrefetchTimer)
        this.completionPrefetchTimer = null
      }
    },
    focusCommand(position) {
      this.$nextTick(() => {
        this.$refs.commandInput?.focusAt?.(position)
      })
    },
    onCommandInput() {
      if (this.completionOpen) this.closeCompletion()
      this.scheduleCompletionPrefetch()
    },
    scheduleCompletionPrefetch() {
      if (this.completionPrefetchTimer) {
        clearTimeout(this.completionPrefetchTimer)
        this.completionPrefetchTimer = null
      }
      if (!this.connected || !this.sshSessionId || !String(this.command || '').trim()) return
      this.completionPrefetchTimer = setTimeout(() => {
        this.completionPrefetchTimer = null
        if (!this.connected || !this.sshSessionId) return
        prefetchSshCompletion(this.api, this.sshSessionId, this.command || '')
      }, 60)
    },
    onCompletionMouseDown(event) {
      event.preventDefault()
    },
    applyCompletion(index, closeAfter = false) {
      const item = this.completionItems[index]
      if (!item) return
      const next = applyCompletionLine(this.completionBase, this.completionStart, this.completionEnd, item)
      if (!next) return
      this.command = next.value
      this.completionIndex = index
      if (closeAfter) this.closeCompletion()
      this.focusCommand(next.cursor)
    },
    chooseCompletion(index) {
      this.applyCompletion(index, true)
    },
    async requestCompletion() {
      if (!this.connected || !this.sshSessionId) return
      if (this.completionOpen && this.completionItems.length) {
        this.applyCompletion((this.completionIndex + 1) % this.completionItems.length)
        return
      }
      const line = String(this.command || '')
      const result = await requestSshCompletion(this.api, this.sshSessionId, line)
      if (this.command !== line) return
      const candidates = Array.isArray(result?.candidates) ? result.candidates : []
      if (!result?.ok || !candidates.length) {
        this.closeCompletion()
        return
      }
      if (candidates.length === 1) {
        const applied = applyCompletionLine(line, result.start, result.end, candidates[0])
        if (applied) {
          this.command = applied.value
          this.focusCommand(applied.cursor)
        }
        this.closeCompletion()
        return
      }
      let base = line
      let start = result.start
      let end = result.end
      const token = String(result.token || '')
      if (result.common && result.common.length > token.length) {
        base = `${line.slice(0, start)}${result.common}${line.slice(end)}`
        end = start + result.common.length
        this.command = base
        this.focusCommand(end)
      }
      this.completionItems = candidates
      this.completionIndex = 0
      this.completionBase = base
      this.completionStart = start
      this.completionEnd = end
      this.completionOpen = true
      this.$nextTick(() => {
        const el = this.$refs.completionList?.querySelector('.completion-item.active')
        el?.scrollIntoView({ block: 'nearest' })
      })
    },
    moveCompletion(step) {
      const total = this.completionItems.length
      if (!total) return
      this.completionIndex = (this.completionIndex + step + total) % total
      this.$nextTick(() => {
        const el = this.$refs.completionList?.querySelector('.completion-item.active')
        el?.scrollIntoView({ block: 'nearest' })
      })
    },
    completionBadge(item) {
      return completionBadge(item)
    },
    onCommandKeydown(event) {
      if (this.completionOpen) {
        if (event.key === 'ArrowDown') {
          event.preventDefault()
          this.moveCompletion(1)
          return
        }
        if (event.key === 'ArrowUp') {
          event.preventDefault()
          this.moveCompletion(-1)
          return
        }
        if (event.key === 'Escape') {
          event.preventDefault()
          this.closeCompletion()
          return
        }
        if (event.key === 'Tab') {
          event.preventDefault()
          this.requestCompletion()
          return
        }
        if (event.key === 'Enter') {
          event.preventDefault()
          this.applyCompletion(this.completionIndex, true)
          return
        }
      }
      if (event.key === 'Enter') {
        event.preventDefault()
        this.closeCompletion()
        this.sendCommand()
        return
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault()
        if (!this.commandHistory.length) return
        if (this.historyIndex === -1) this.historyIndex = this.commandHistory.length
        this.historyIndex = Math.max(0, this.historyIndex - 1)
        this.command = this.commandHistory[this.historyIndex]
        return
      }
      if (event.key === 'ArrowDown') {
        event.preventDefault()
        if (this.historyIndex === -1) return
        this.historyIndex += 1
        if (this.historyIndex >= this.commandHistory.length) {
          this.historyIndex = -1
          this.command = ''
        } else {
          this.command = this.commandHistory[this.historyIndex]
        }
        return
      }
      if (event.key === 'Tab') {
        event.preventDefault()
        this.requestCompletion()
        return
      }
      // Ctrl 组合键直接转发控制字符；有选中文本时保留复制行为
      if (event.ctrlKey) {
        const key = event.key.toLowerCase()
        const selection = window.getSelection()?.toString()
        if (key === 'c' && selection) return
        const controlMap = {
          a: '\x01',
          c: '\x03',
          d: '\x04',
          l: '\x0c',
          u: '\x15',
          w: '\x17',
          z: '\x1a'
        }
        if (controlMap[key]) {
          event.preventDefault()
          this.closeCompletion()
          this.api?.sshInput?.(this.sshSessionId, controlMap[key])
        }
      }
    }
  }
}
</script>

<template>
  <section
    ref="root"
    class="ionly-card"
    :class="[size, mode, { compact: !fullscreen, short: shortCard && mode === 'calendar' }]"
  >
    <header class="card-head">
      <div class="head-title">
        <span class="title-text">{{ title }}</span>
        <span v-if="mode === 'server' && servers.length" class="head-sub mono">
          {{ serverForm.host || '未配置' }}{{ serverForm.host ? `:${serverForm.port || 22}` : '' }}
        </span>
        <span v-else-if="mode === 'events'" class="head-sub">{{ cardEvents.length }} 个事件</span>
        <span v-else-if="mode === 'logs'" class="head-sub">{{ sortedLogs.length }} 条记录</span>
      </div>

      <div class="head-actions">
        <template v-if="mode === 'hardware'">
          <button class="mini-btn" type="button" @click="$emit('show-hardware')">显示全部</button>
        </template>

        <template v-else-if="mode === 'events' || mode === 'calendar' || mode === 'todayEvents'">
          <button class="mini-btn" type="button" title="新增事件" @click="$emit('add-event')">＋</button>
        </template>

        <template v-else-if="mode === 'logs'">
          <button class="mini-btn" type="button" title="邮件提醒配置" @click="$emit('open-smtp')">邮件</button>
        </template>

        <template v-else-if="mode === 'commands'">
          <button class="mini-btn" type="button" title="设置四个快捷命令" @click="openCommandsConfig">设置</button>
        </template>

        <template v-else-if="mode === 'server'">
          <select class="mini-select" :value="activeServerId" @change="selectServer">
            <option v-if="!servers.length" value="">未配置</option>
            <option v-for="server in servers" :key="server.id" :value="server.id">{{ server.name }}</option>
          </select>
          <button v-if="!connected" class="mini-btn primary" type="button" :disabled="connecting" @click="connectServer">
            {{ connecting ? '连接中' : '连接' }}
          </button>
          <button v-else class="mini-btn danger" type="button" @click="disconnectServer">断开</button>
          <button v-if="connected && terminalText" class="mini-btn" type="button" title="清空终端输出" @click="terminalText = ''">清空</button>
          <button class="mini-btn" type="button" title="服务器配置" @click="openServerConfig">⚙</button>
        </template>

        <template v-else-if="mode === 'clock' && fullscreen">
          <button class="mini-btn" type="button" title="退出全屏" @click="$emit('toggle-fullscreen')">退出全屏</button>
        </template>

        <template v-else-if="mode === 'history'">
          <button class="head-link" type="button" @click="openHistory">查看详细趋势</button>
        </template>

        <select
          v-if="editMode"
          class="mode-select"
          :value="mode"
          @change="changeMode"
          @click.stop
        >
          <option v-for="option in options" :key="option.value" :value="option.value">{{ option.label }}</option>
        </select>
      </div>

      <Teleport to="body">
        <div v-if="mode === 'commands' && commandsOpen && editingCommandIndex === null" class="modal-mask server-mask">
          <div class="server-popover command-popover" @click.stop>
            <div class="popover-title">快捷动作设置</div>
            <div class="command-list">
              <button
                v-for="(item, index) in commandDraft"
                :key="index"
                class="command-list-item"
                type="button"
                @click="openCommandEditor(index)"
              >
                <span class="command-list-label truncate">{{ item.label || `按钮 ${index + 1}` }}</span>
                <span class="command-list-summary truncate">{{ commandSummary(item) }}</span>
                <span class="command-list-arrow">›</span>
              </button>
            </div>
            <div class="row between">
              <button class="btn sm" type="button" @click="cancelCommandsConfig">取消</button>
              <button class="btn sm primary" type="button" @click="saveCommands">保存设置</button>
            </div>
          </div>
        </div>
      </Teleport>

      <Teleport to="body">
        <div v-if="mode === 'commands' && commandsOpen && editingCommandIndex !== null" class="modal-mask server-mask">
          <div class="server-popover command-popover" @click.stop>
            <div class="popover-title command-edit-head">
              <span>配置按钮 {{ editingCommandIndex + 1 }}</span>
              <button class="btn sm command-add-step" type="button" @click="addCommandStep">添加步骤</button>
            </div>
            <input v-model="editingCommand.label" class="input command-label-input" :placeholder="`按钮 ${editingCommandIndex + 1} 名称`" maxlength="20" />
            <div class="command-steps">
              <div
                v-for="(step, stepIndex) in editingCommand.steps"
                :key="commandStepKeys[stepIndex] || stepIndex"
                class="command-step-row"
                :class="{
                  dragging: draggingCommandStep === stepIndex,
                  'drag-over': dragOverCommandStep === stepIndex && draggingCommandStep !== stepIndex
                }"
                @dragover="onCommandStepDragOver(stepIndex, $event)"
                @drop="onCommandStepDrop(stepIndex, $event)"
              >
                <span
                  class="command-step-drag"
                  :class="{ disabled: editingCommand.steps.length <= 1 }"
                  :draggable="editingCommand.steps.length > 1"
                  title="拖拽调整步骤顺序"
                  @dragstart="onCommandStepDragStart(stepIndex, $event)"
                  @dragend="onCommandStepDragEnd"
                >⋮⋮</span>
                <span class="command-step-index">{{ stepIndex + 1 }}</span>
                <ActionInput
                  v-model:type="step.type"
                  v-model:value="step.value"
                  v-model:content="step.content"
                  v-model:unit="step.unit"
                  v-model:keep-running="step.keepRunning"
                  :allow-stop-keep="false"
                  stacked
                />
                <button
                  v-if="editingCommand.steps.length > 1"
                  class="icon-btn command-step-remove"
                  type="button"
                  title="删除步骤"
                  @click="removeCommandStep(stepIndex)"
                >✕</button>
              </div>
            </div>
            <div class="row between">
              <button class="btn sm" type="button" @click="closeCommandEditor">返回</button>
              <button class="btn sm primary" type="button" @click="saveCommandEditor">保存</button>
            </div>
          </div>
        </div>
      </Teleport>

      <Teleport to="body">
        <div v-if="mode === 'server' && serverConfigOpen" class="modal-mask server-mask">
          <div class="server-popover" @click.stop>
            <div class="popover-title">服务器配置</div>
            <label class="field">
              <span class="label">名称</span>
              <input v-model="serverForm.name" class="input" placeholder="默认服务器" />
            </label>
            <label class="field">
              <span class="label">地址</span>
              <input v-model="serverForm.host" class="input" placeholder="192.168.1.1" />
            </label>
            <div class="popover-row">
              <label class="field">
                <span class="label">端口</span>
                <input v-model.number="serverForm.port" class="input" type="number" />
              </label>
              <label class="field">
                <span class="label">用户名</span>
                <input v-model="serverForm.username" class="input" placeholder="root" />
              </label>
            </div>
            <label class="field">
              <span class="label">认证方式</span>
              <select v-model="serverForm.authType" class="input">
                <option value="password">密码</option>
                <option value="key">私钥</option>
              </select>
            </label>
            <label v-if="serverForm.authType !== 'key'" class="field">
              <span class="label">密码</span>
              <input v-model="serverForm.password" class="input" type="password" placeholder="密码" />
            </label>
            <template v-else>
              <label class="field">
                <span class="label">私钥内容</span>
                <textarea v-model="serverForm.privateKey" class="input server-key" rows="4" placeholder="-----BEGIN OPENSSH PRIVATE KEY-----"></textarea>
              </label>
              <label class="field">
                <span class="label">私钥口令（可选）</span>
                <input v-model="serverForm.passphrase" class="input" type="password" placeholder="passphrase" />
              </label>
            </template>
            <div class="row between">
              <button class="btn sm" type="button" @click="serverConfigOpen = false">取消</button>
              <button class="btn sm primary" type="button" @click="saveServerConfig">保存配置</button>
            </div>
          </div>
        </div>
      </Teleport>
    </header>

    <div class="card-body" :class="{ 'calendar-compact': shortCard && mode === 'calendar' }">
      <!-- 系统信息 -->
      <template v-if="mode === 'system'">
        <div class="system-card">
          <div class="system-grid">
            <div v-for="item in systemDisplayStats" :key="item.label" class="system-item">
              <span class="stat-label">{{ item.label }}</span>
              <span class="stat-value truncate" :title="item.value">{{ item.value }}</span>
            </div>
          </div>
          <div class="system-usage">
            <div v-for="item in systemUsage" :key="item.key" class="usage-item">
              <div class="usage-head">
                <span>{{ item.label }}</span>
                <span class="usage-value">{{ item.text }}</span>
              </div>
              <div class="usage-track">
                <div class="usage-fill" :class="item.key" :style="{ width: `${item.percent}%` }"></div>
              </div>
              <div class="usage-detail">{{ item.detail }}</div>
            </div>
          </div>
        </div>
      </template>

      <!-- 硬件状态（四张折线图） -->
      <template v-else-if="mode === 'hardware'">
        <div class="hardware-grid">
          <div v-for="chart in hardwareCharts" :key="chart.key" class="chart-box">
            <div class="chart-head">
              <span class="chart-label">{{ chart.label }}</span>
              <span class="chart-value" :style="{ color: chart.color }">{{ chart.value }}</span>
            </div>
            <svg class="spark" viewBox="0 0 100 36" preserveAspectRatio="none">
              <polygon :points="chartAreaPoints(chart.key)" :fill="chart.color" opacity="0.1" />
              <polyline
                :points="chartPoints(chart.key)"
                fill="none"
                :stroke="chart.color"
                stroke-width="1.4"
                stroke-linejoin="round"
                stroke-linecap="round"
                vector-effect="non-scaling-stroke"
              />
            </svg>
          </div>
        </div>
      </template>

      <!-- 当前时间 -->
      <template v-else-if="mode === 'clock'">
        <div class="clock">
          <div class="clock-time">{{ clockTime }}</div>
          <div class="clock-date">{{ clockDate }}</div>
        </div>
      </template>

      <!-- 日历 -->
      <template v-else-if="mode === 'calendar'">
        <div class="calendar">
          <div class="calendar-head">
            <button class="mini-btn nav" type="button" aria-label="上个月" @click="calendarPrev">‹</button>
            <span class="calendar-title">{{ calendarTitle }}</span>
            <div class="calendar-actions">
              <button class="mini-btn today-btn" type="button" @click="calendarToday">今天</button>
              <button class="mini-btn nav" type="button" aria-label="下个月" @click="calendarNext">›</button>
            </div>
          </div>
          <div class="calendar-weekdays">
            <span
              v-for="(day, index) in calendarWeekdays"
              :key="day"
              :class="{ weekend: index >= 5 }"
            >{{ day }}</span>
          </div>
          <div class="calendar-days">
            <button
              v-for="(cell, index) in calendarCells"
              :key="cell.key"
              class="calendar-day"
              :class="{ other: cell.other, today: cell.today, has: cell.count > 0, weekend: index % 7 >= 5 }"
              type="button"
              @click="onDayClick(cell)"
            >
              <span class="day-number">{{ cell.day }}</span>
              <span v-if="cell.count" class="day-dot" :title="`${cell.count} 个事件`"></span>
            </button>
          </div>
        </div>
      </template>

      <!-- 事件 -->
      <template v-else-if="mode === 'events'">
        <div class="event-panel scroll-area">
          <div v-if="!cardEvents.length" class="empty">暂无事件，点击右上角 + 添加</div>
          <div
            v-for="event in cardEvents"
            :key="event.id"
            class="event-line"
            :class="{
              disabled: !event.enabled,
              today: isToday(event),
              clickable: event.triggerMode === 'click' || event.triggerMode === 'both'
            }"
            @click="onEventClick(event)"
          >
            <div class="event-time">
              <span class="mono">{{ String(event.time || '').slice(0, 5) }}</span>
              <span v-if="isToday(event)" class="today-tag">今日</span>
            </div>
            <div class="event-info">
              <span class="event-name truncate">{{ event.title || '未命名事件' }}</span>
              <span class="event-meta truncate">
                {{ eventDateLabel(event) }} · {{ triggerLabel(event) }}
                <template v-if="!event.enabled"> · 已停用</template>
              </span>
            </div>
            <div class="event-buttons">
              <button class="mini-btn" type="button" @click.stop="$emit('edit-event', event)">编辑</button>
              <button class="mini-btn danger" type="button" @click.stop="$emit('remove-event', event.id)">删除</button>
            </div>
          </div>
        </div>
      </template>

      <!-- 事件日志 -->
      <template v-else-if="mode === 'logs'">
        <div class="log-panel scroll-area">
          <div v-if="!sortedLogs.length" class="empty">暂无触发记录</div>
          <div
            v-for="log in sortedLogs"
            :key="log.id"
            class="log-line clickable"
            title="查看运行状态记录"
            @click="openLogDetail(log)"
          >
            <span class="log-dot" :class="log.source === 'click' ? 'manual' : log.source === 'condition' ? 'condition' : ''"></span>
            <span class="log-time mono">{{ formatLogTime(log.at) }}</span>
            <span class="log-title truncate" :title="log.title">{{ log.title || '未命名事件' }}</span>
            <span class="log-badge" :class="log.source === 'click' ? 'manual' : log.source === 'condition' ? 'condition' : 'auto'">
              {{ log.source === 'click' ? '手动' : log.source === 'condition' ? '条件' : '定时' }}
            </span>
          </div>
        </div>
      </template>

      <!-- 服务器 -->
      <template v-else-if="mode === 'server'">
        <div class="server-card">
          <div ref="terminal" class="terminal scroll-area" @click="$refs.commandInput?.focus()">
            <pre v-if="terminalText" class="terminal-text">{{ terminalText }}</pre>
            <div v-else class="terminal-placeholder">
              {{ servers.length ? '点击右上角「连接」开始远程会话' : '点击右上角 ⚙ 配置服务器' }}
            </div>
          </div>
          <div class="command-row-wrap">
            <div v-if="completionOpen" ref="completionList" class="completion-popup" @mousedown="onCompletionMouseDown">
              <button
                v-for="(item, index) in completionItems"
                :key="`${item.value}-${index}`"
                class="completion-item"
                :class="{ active: index === completionIndex }"
                type="button"
                @mouseenter="completionIndex = index"
                @click="chooseCompletion(index)"
              >
                <span class="completion-badge" :class="item.kind">{{ completionBadge(item) }}</span>
                <span class="completion-label truncate">{{ item.label }}</span>
              </button>
            </div>
            <div class="command-row">
              <span class="prompt">$</span>
              <CommandField
                ref="commandInput"
                v-model="command"
                class="command-input"
                plain
                :disabled="!connected"
                placeholder="Tab 补全文件/目录，↑↓ 历史"
                @input="onCommandInput"
                @keydown="onCommandKeydown"
              />
              <button class="mini-btn primary" type="button" :disabled="!connected" @click="sendCommand">执行</button>
            </div>
          </div>
        </div>
      </template>

      <!-- 快捷命令：四个可配置按钮 -->
      <template v-else-if="mode === 'commands'">
        <div class="commands-panel">
          <ActionRunner
            v-for="(item, index) in commandButtons"
            :key="index"
            :steps="item.steps"
            :label="item.label || `动作 ${index + 1}`"
            @result="showCommandResult"
          />
        </div>
        <div v-if="commandResult" class="command-result" :class="{ error: !commandResult.ok }">
          {{ commandResult.text }}
        </div>
      </template>

      <!-- 使用率 -->
      <template v-else-if="mode === 'usage'">
        <div v-if="size === 'small'" class="usage-panel">
          <div v-for="item in usageItems" :key="item.key" class="usage-row">
            <span class="stat-label">{{ item.shortLabel }}</span>
            <div class="progress">
              <div class="progress-fill" :style="{ width: `${item.percent}%` }"></div>
              <span class="progress-text">{{ item.text }}</span>
            </div>
          </div>
        </div>
        <div v-else class="usage-large">
          <div v-for="item in usageItems" :key="item.key" class="usage-tile" :class="item.key">
            <div class="usage-tile-left">
              <span class="usage-tile-label">
                <i class="usage-dot" :style="{ background: item.color }"></i>
                <span class="usage-tile-name">{{ item.label }}</span>
              </span>
              <span class="usage-tile-value mono">{{ item.text }}</span>
            </div>
            <div class="usage-tile-mid">
              <div class="progress">
                <div class="progress-fill" :class="item.key" :style="{ width: `${item.percent}%` }"></div>
              </div>
              <div class="usage-tile-foot">
                <span class="usage-tile-detail">{{ item.detail }}</span>
                <span class="usage-tile-peak">峰值 {{ item.peak }}</span>
              </div>
            </div>
            <div class="usage-tile-chart">
              <svg v-if="item.points" class="spark" viewBox="0 0 100 36" preserveAspectRatio="none">
                <polygon :points="item.area" :fill="item.color" opacity="0.1" />
                <polyline
                  :points="item.points"
                  fill="none"
                  :stroke="item.color"
                  stroke-width="1.4"
                  stroke-linejoin="round"
                  stroke-linecap="round"
                  vector-effect="non-scaling-stroke"
                />
              </svg>
              <span v-else class="usage-tile-placeholder">采样中…</span>
            </div>
          </div>
        </div>
      </template>

      <!-- 内存 -->
      <template v-else-if="mode === 'memory'">
        <div class="usage-panel">
          <div class="big-value">{{ statusMemory ? formatBytes(statusMemory.used) : '—' }}</div>
          <div class="sub-value">共 {{ statusMemory ? formatBytes(statusMemory.total) : '—' }}</div>
          <div class="progress">
            <div class="progress-fill" :style="{ width: `${statusMemory?.usage || 0}%` }"></div>
            <span class="progress-text">{{ statusMemory?.usage || 0 }}%</span>
          </div>
        </div>
      </template>

      <!-- 磁盘与分区 -->
      <template v-else-if="mode === 'disk'">
        <div class="disk-panel">
          <div class="disk-summary">
            <div class="disk-summary-line">
              <span class="big-value">{{ statusStorage ? formatBytes(statusStorage.used) : '—' }}</span>
              <span class="disk-percent mono">{{ storagePercent }}%</span>
            </div>
            <div class="sub-value">
              共 {{ statusStorage ? formatBytes(statusStorage.total) : '—' }} · 可用 {{ statusStorage ? formatBytes(statusStorage.free) : '—' }}
            </div>
            <div class="progress">
              <div class="progress-fill" :style="{ width: `${storagePercent}%` }"></div>
            </div>
          </div>
          <div v-if="driveList.length" class="disk-drives scroll-area">
            <div v-for="drive in driveList" :key="drive.name" class="drive-item">
              <div class="drive-head">
                <span class="drive-name mono">{{ drive.name }}</span>
                <span class="drive-meta">已用 {{ formatBytes(drive.used) }} / {{ formatBytes(drive.total) }}</span>
                <span class="drive-usage mono">{{ drive.percent }}%</span>
              </div>
              <div class="progress">
                <div class="progress-fill" :class="{ warn: drive.percent >= 85 }" :style="{ width: `${drive.percent}%` }"></div>
              </div>
            </div>
          </div>
        </div>
      </template>

      <!-- 网络 -->
      <template v-else-if="mode === 'network'">
        <div class="network-panel">
          <div class="network-ip mono">{{ status?.ip || '—' }}</div>
          <div class="network-meta">{{ status?.hostname || '—' }}</div>
          <div class="network-meta">{{ status?.platform || '—' }}</div>
        </div>
      </template>

      <!-- 运行时间 -->
      <template v-else-if="mode === 'uptime'">
        <div class="uptime-panel">
          <div class="uptime-row">
            <span class="stat-label">系统运行</span>
            <span class="uptime-value mono">{{ formatDuration(systemUptime) }}</span>
          </div>
          <div class="uptime-row">
            <span class="stat-label">应用运行</span>
            <span class="uptime-value mono">{{ formatDuration(appUptime) }}</span>
          </div>
        </div>
      </template>

      <!-- 今日事件与统计 -->
      <template v-else-if="mode === 'todayEvents'">
        <div class="today-panel">
          <div class="today-main">
            <div class="today-count">{{ todayEvents.length }}<span class="unit">个</span></div>
            <div class="today-list">
              <div v-for="event in todayEvents.slice(0, 3)" :key="event.id" class="today-line">
                <span class="mono">{{ event.time }}</span>
                <span class="truncate">{{ event.title }}</span>
              </div>
              <div v-if="!todayEvents.length" class="dim">今日暂无事件</div>
            </div>
          </div>
          <div class="today-stats">
            <span>全部 <b>{{ eventStats.total }}</b></span>
            <span>启用 <b>{{ eventStats.enabled }}</b></span>
            <span>条件 <b>{{ eventStats.condition }}</b></span>
            <span>停用 <b>{{ eventStats.disabled }}</b></span>
          </div>
        </div>
      </template>

      <!-- 主机信息 -->
      <template v-else-if="mode === 'host'">
        <div class="host-panel">
          <div class="host-name truncate" :title="hostInfo.hostname">{{ hostInfo.hostname }}</div>
          <div class="host-ip mono truncate">{{ hostInfo.ip }}</div>
          <div class="host-tags">
            <span class="host-tag truncate" :title="hostInfo.platform">{{ hostInfo.platform }}</span>
            <span class="host-tag">{{ hostInfo.cores }}</span>
          </div>
        </div>
      </template>

      <!-- 显卡状态 -->
      <template v-else-if="mode === 'gpu'">
        <div class="gpu-panel">
          <div class="gpu-model" :title="gpuInfo.model">{{ gpuInfo.model }}</div>
          <div class="gpu-metrics">
            <span class="gpu-chip freq">{{ gpuInfo.freq }}</span>
            <span class="gpu-chip temp">{{ gpuInfo.temp }}</span>
          </div>
        </div>
      </template>

      <!-- 下一事件 -->
      <template v-else-if="mode === 'nextEvent'">
        <div class="next-panel">
          <template v-if="nextEventInfo">
            <div class="next-count mono">{{ nextEventInfo.countdown }}</div>
            <div class="next-title truncate" :title="nextEventInfo.title">{{ nextEventInfo.title }}</div>
            <div class="next-meta">{{ nextEventInfo.when }}</div>
          </template>
          <div v-else class="next-empty">暂无待触发事件</div>
        </div>
      </template>

      <!-- 版本信息 -->
      <template v-else-if="mode === 'version'">
        <div class="version-panel">
          <div class="version-main">V{{ status?.appVersion || '—' }}</div>
          <div class="version-chips">
            <span>Electron {{ status?.electron || '—' }}</span>
            <span>Chromium {{ status?.chrome || '—' }}</span>
            <span>Node {{ status?.node || '—' }}</span>
          </div>
        </div>
      </template>

      <!-- 实时网速 -->
      <template v-else-if="mode === 'netSpeed'">
        <div v-if="size === 'small'" class="netspeed-panel">
          <div class="netspeed-row down">
            <span class="netspeed-arrow">↓</span>
            <div class="netspeed-info">
              <span class="stat-label">下载</span>
              <span class="netspeed-value mono">{{ formatSpeed(networkSpeed.down) }}</span>
            </div>
          </div>
          <div class="netspeed-row up">
            <span class="netspeed-arrow">↑</span>
            <div class="netspeed-info">
              <span class="stat-label">上传</span>
              <span class="netspeed-value mono">{{ formatSpeed(networkSpeed.up) }}</span>
            </div>
          </div>
        </div>
        <div v-else class="netspeed-large">
          <div class="netspeed-large-head">
            <div class="netspeed-stat down">
              <div class="netspeed-stat-label"><span class="netspeed-arrow">↓</span><span>下载</span></div>
              <div class="netspeed-big mono">{{ formatSpeed(networkSpeed.down) }}</div>
            </div>
            <div class="netspeed-stat up">
              <div class="netspeed-stat-label"><span class="netspeed-arrow">↑</span><span>上传</span></div>
              <div class="netspeed-big mono">{{ formatSpeed(networkSpeed.up) }}</div>
            </div>
          </div>
          <div class="netspeed-chart">
            <svg v-if="speedChart" class="spark" viewBox="0 0 100 36" preserveAspectRatio="none">
              <polygon :points="speedChart.down.area" fill="#16a34a" opacity="0.1" />
              <polyline
                :points="speedChart.down.points"
                fill="none"
                stroke="#16a34a"
                stroke-width="1.4"
                stroke-linejoin="round"
                stroke-linecap="round"
                vector-effect="non-scaling-stroke"
              />
              <polygon :points="speedChart.up.area" fill="#2f6fed" opacity="0.1" />
              <polyline
                :points="speedChart.up.points"
                fill="none"
                stroke="#2f6fed"
                stroke-width="1.4"
                stroke-linejoin="round"
                stroke-linecap="round"
                vector-effect="non-scaling-stroke"
              />
            </svg>
            <div v-else class="empty">正在采样网速…</div>
          </div>
          <div class="netspeed-foot">
            <span class="netspeed-legend down">↓ 峰值 {{ formatSpeed(speedChart?.maxDown || 0) }}</span>
            <span class="netspeed-legend up">↑ 峰值 {{ formatSpeed(speedChart?.maxUp || 0) }}</span>
            <span class="muted">{{ speedChart?.count || 0 }} 个采样</span>
          </div>
        </div>
      </template>

      <!-- 进程占用 -->
      <template v-else-if="mode === 'processes'">
        <div class="process-panel scroll-area">
          <div v-if="!processList.length" class="empty">正在读取进程信息…</div>
          <div v-for="proc in processList" :key="proc.pid" class="process-row">
            <span class="process-name truncate" :title="proc.name">{{ proc.name }}</span>
            <span class="process-pid mono">{{ proc.pid }}</span>
            <span class="process-cpu mono">{{ proc.cpuPercent }}%</span>
            <span class="process-mem mono">{{ proc.memMB >= 1024 ? `${(proc.memMB / 1024).toFixed(2)} GB` : `${Math.round(proc.memMB)} MB` }}</span>
            <button
              class="mini-btn danger process-kill"
              type="button"
              :disabled="killingPid === proc.pid"
              @click="killProcess(proc)"
            >结束</button>
          </div>
        </div>
      </template>

      <!-- 电池状态 -->
      <template v-else-if="mode === 'battery'">
        <div v-if="batteryInfo" class="battery-panel">
          <div class="battery-head">
            <span class="battery-percent mono">{{ batteryInfo.percent }}%</span>
            <span class="battery-status" :class="{ charging: batteryInfo.charging }">{{ batteryInfo.statusText }}</span>
          </div>
          <div class="progress">
            <div class="progress-fill battery-fill" :class="{ charging: batteryInfo.charging }" :style="{ width: `${batteryInfo.percent}%` }"></div>
          </div>
          <div class="battery-fan">
            <span class="stat-label">风扇转速</span>
            <span class="mono">{{ batteryInfo.fan }}</span>
          </div>
        </div>
        <div v-else class="empty">未检测到电池</div>
      </template>

      <!-- CPU 与温度 -->
      <template v-else-if="mode === 'cpu'">
        <div class="cpu-panel">
          <div class="cpu-head">
            <span class="cpu-usage mono">{{ cpuInfo.usage }}%</span>
            <span class="cpu-cores">{{ cpuInfo.cores ? `${cpuInfo.cores} 线程` : '—' }}</span>
          </div>
          <div class="progress">
            <div class="progress-fill" :style="{ width: `${cpuInfo.usage}%` }"></div>
          </div>
          <div class="cpu-model truncate" :title="cpuInfo.model">{{ cpuInfo.model }}</div>
          <div class="cpu-chips">
            <span class="cpu-chip freq">{{ cpuInfo.frequency }}</span>
            <span class="cpu-chip cpu-temp" :class="tempLevel(thermalInfo.cpuValue)">CPU {{ thermalInfo.cpuText }}</span>
            <span class="cpu-chip gpu-temp" :class="tempLevel(thermalInfo.gpuValue)">GPU {{ thermalInfo.gpuText }}</span>
            <span class="cpu-chip fan">风扇 {{ thermalInfo.fan }}</span>
          </div>
        </div>
      </template>

      <!-- 历史趋势 -->
      <template v-else-if="mode === 'history'">
        <div v-if="size === 'small'" class="history-panel">
          <template v-if="historyPreview">
            <div class="history-card">
              <div class="history-card-head">
                <span class="stat-label">CPU 使用率 · 24 小时</span>
                <span class="history-avg mono">均 {{ historyPreview.avg }}%</span>
              </div>
              <svg class="spark history-spark" viewBox="0 0 100 36" preserveAspectRatio="none">
                <polygon :points="historyPreview.area" fill="#2f6fed" opacity="0.12" />
                <polyline
                  :points="historyPreview.points"
                  fill="none"
                  stroke="#2f6fed"
                  stroke-width="1.5"
                  stroke-linejoin="round"
                  stroke-linecap="round"
                  vector-effect="non-scaling-stroke"
                />
              </svg>
              <div class="history-foot">
                <span class="muted">峰值 {{ historyPreview.max }}%</span>
                <span class="muted">{{ historyPreview.count }} 个采样</span>
              </div>
            </div>
          </template>
          <template v-else>
            <div class="empty">暂无历史记录</div>
            <button class="btn sm" type="button" @click="loadHistory">刷新</button>
          </template>
        </div>
        <div v-else class="history-panel">
          <template v-if="hasHistoryData">
            <div class="history-grid">
              <div v-for="item in historyMetrics" :key="item.key" class="history-card">
                <div class="history-card-head">
                  <span class="stat-label">{{ item.label }}</span>
                  <span class="history-avg mono" :style="{ color: item.color }">{{ item.value }}</span>
                </div>
                <svg v-if="item.hasData" class="spark history-spark" viewBox="0 0 100 36" preserveAspectRatio="none">
                  <polygon :points="item.area" :fill="item.color" opacity="0.12" />
                  <polyline
                    :points="item.points"
                    fill="none"
                    :stroke="item.color"
                    stroke-width="1.5"
                    stroke-linejoin="round"
                    stroke-linecap="round"
                    vector-effect="non-scaling-stroke"
                  />
                </svg>
                <div v-else class="history-card-empty">暂无采样</div>
                <div class="history-foot">
                  <span class="muted">均 {{ item.avg }}</span>
                  <span class="muted">峰 {{ item.max }}</span>
                </div>
              </div>
            </div>
          </template>
          <template v-else>
            <div class="empty">暂无历史记录</div>
            <button class="btn sm" type="button" @click="loadHistory">刷新</button>
          </template>
        </div>
      </template>

      <!-- CPU / GPU 频率温度 -->
      <template v-else-if="isMetricMode">
        <div class="metric-panel">
          <div class="metric-value" :style="{ color: metricMeta.color }">{{ metricValue }}</div>
          <svg class="spark metric-spark" viewBox="0 0 100 36" preserveAspectRatio="none">
            <polygon :points="chartAreaPoints(mode)" :fill="metricMeta.color" opacity="0.12" />
            <polyline
              :points="chartPoints(mode)"
              fill="none"
              :stroke="metricMeta.color"
              stroke-width="1.5"
              stroke-linejoin="round"
              stroke-linecap="round"
              vector-effect="non-scaling-stroke"
            />
          </svg>
        </div>
      </template>

      <!-- 空白 -->
      <template v-else>
        <div class="empty">
          <span v-if="editMode">在右上角选择卡片内容</span>
          <span v-else>空白卡片</span>
        </div>
      </template>
    </div>
    <LogDetailModal v-model:open="logDetailOpen" :log="selectedLog" />
    <HistoryTrendModal v-model:open="historyOpen" :samples="historySamples" />
  </section>
</template>

<style scoped>
.ionly-card {
  position: relative;
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
  background: var(--panel);
  border: 1px solid var(--border);
  border-radius: 12px;
  box-shadow: var(--shadow);
  transition: box-shadow var(--transition), border-color var(--transition);
}

.ionly-card:hover {
  border-color: rgba(47, 111, 237, 0.28);
  box-shadow: 0 6px 18px rgba(47, 111, 237, 0.08);
}

.card-head {
  position: relative;
  z-index: 5;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  height: 32px;
  padding: 0 10px;
  border-bottom: 1px solid var(--border);
  background: linear-gradient(180deg, #fff, #fbfcfe);
  flex: none;
}

.ionly-card.compact .card-head {
  height: 26px;
  padding: 0 8px;
}

.head-title {
  display: flex;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
}

.title-text {
  font-size: 12px;
  font-weight: 600;
  color: var(--text);
  white-space: nowrap;
}

.ionly-card.compact .title-text {
  font-size: 11px;
}

.head-sub {
  font-size: 11px;
  color: var(--text-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.head-actions {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: none;
}

.mini-btn {
  height: 21px;
  padding: 0 7px;
  border: 1px solid var(--border-strong);
  border-radius: 6px;
  background: #fff;
  color: var(--text-2);
  font-size: 11px;
  cursor: pointer;
  white-space: nowrap;
  transition: all var(--transition);
}

.mini-btn:hover {
  border-color: var(--primary);
  color: var(--primary);
  background: var(--primary-soft);
}

.mini-btn:active {
  transform: translateY(1px);
}

.mini-btn.primary {
  background: var(--primary);
  border-color: var(--primary);
  color: #fff;
}

.mini-btn.danger {
  color: var(--danger);
  border-color: rgba(220, 38, 38, 0.3);
}

.mini-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.mini-select,
.mode-select {
  height: 22px;
  max-width: 110px;
  padding: 0 19px 0 9px;
  border: 1px solid var(--border-strong);
  border-radius: 999px;
  background-color: #fff;
  background-image: linear-gradient(45deg, transparent 50%, #8b95a5 50%),
    linear-gradient(135deg, #8b95a5 50%, transparent 50%);
  background-position: calc(100% - 12px) 9px, calc(100% - 8px) 9px;
  background-size: 4px 4px;
  background-repeat: no-repeat;
  appearance: none;
  font-family: inherit;
  font-size: 10.5px;
  color: var(--text-2);
  outline: none;
  cursor: pointer;
  transition: border-color 0.16s ease, background-color 0.16s ease, box-shadow 0.16s ease, color 0.16s ease;
}

.mini-select:hover,
.mode-select:hover {
  border-color: #b9c1cd;
  background-color: #f7f9fd;
}

.mode-select {
  border-color: rgba(47, 111, 237, 0.35);
  background-color: rgba(47, 111, 237, 0.06);
  background-image: linear-gradient(45deg, transparent 50%, var(--primary) 50%),
    linear-gradient(135deg, var(--primary) 50%, transparent 50%);
  font-weight: 600;
  color: var(--primary);
}

.mode-select:hover {
  border-color: var(--primary);
  background-color: rgba(47, 111, 237, 0.12);
  box-shadow: 0 3px 10px -5px rgba(47, 111, 237, 0.65);
}

.mini-select:focus,
.mode-select:focus {
  border-color: var(--primary);
  box-shadow: 0 0 0 3px rgba(47, 111, 237, 0.16);
}

.card-body {
  flex: 1;
  min-height: 0;
  overflow: hidden;
  padding: 10px 12px;
}

.ionly-card.compact .card-body {
  padding: 7px 9px;
}

/* ---------------- 系统信息 ---------------- */
.system-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px 14px;
  height: 100%;
  overflow: auto;
}

.system-item {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding: 2px 0;
  border-bottom: 1px dashed rgba(228, 231, 236, 0.8);
}

.system-item.wide {
  grid-column: span 2;
}

.stat-label {
  flex: none;
  width: 68px;
  font-size: 11px;
  color: var(--text-2);
}

.stat-value {
  flex: 1;
  min-width: 0;
  font-size: 12px;
  color: var(--text);
  text-align: right;
  user-select: text;
}

/* ---------------- 图表 ---------------- */
.hardware-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  grid-template-rows: repeat(2, minmax(0, 1fr));
  gap: 8px;
  height: 100%;
}

.chart-box {
  display: flex;
  flex-direction: column;
  min-height: 0;
  padding: 6px 8px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--panel-soft);
}

.chart-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  flex: none;
}

.chart-label {
  font-size: 11px;
  color: var(--text-2);
}

.chart-value {
  font-size: 12px;
  font-weight: 600;
}

.spark {
  width: 100%;
  flex: 1;
  min-height: 24px;
  margin-top: 2px;
}

/* ---------------- 时钟 ---------------- */
.clock {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100%;
  gap: 4px;
}

.clock-time {
  font-family: "Cascadia Mono", Consolas, monospace;
  font-size: clamp(26px, 4vw, 44px);
  font-weight: 600;
  letter-spacing: 2px;
  color: var(--text);
  line-height: 1.1;
}

.clock-date {
  font-size: 12px;
  color: var(--text-2);
}

.fullscreen .clock-time {
  font-size: clamp(34px, 5vw, 60px);
}

/* ---------------- 日历 ---------------- */
.calendar {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  padding-top: 1px;
}

.calendar-head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: none;
  margin-bottom: 5px;
}

.calendar-title {
  flex: 1;
  font-size: 12.5px;
  font-weight: 600;
  letter-spacing: 0.3px;
  text-align: center;
  color: var(--text);
}

.calendar-actions {
  display: flex;
  align-items: center;
  gap: 4px;
}

.calendar-head .mini-btn {
  height: 22px;
  min-width: 22px;
  padding: 0 6px;
  border-radius: 7px;
}

.calendar-head .mini-btn.nav {
  padding: 0;
  font-size: 15px;
  line-height: 1;
  color: var(--text-2);
}

.calendar-head .mini-btn.today-btn {
  border-color: transparent;
  background: var(--primary-soft);
  color: var(--primary);
  font-size: 10.5px;
}

.calendar-weekdays {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  flex: none;
  padding-bottom: 4px;
  border-bottom: 1px solid #eef1f7;
  font-size: 10px;
  letter-spacing: 0.5px;
  color: var(--text-3);
  text-align: center;
}

.calendar-weekdays .weekend {
  color: #cf8b6a;
}

.calendar-days {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  grid-auto-rows: minmax(18px, 1fr);
  gap: 2px;
  flex: 1;
  min-height: 0;
  margin-top: 4px;
  overflow: auto;
}

.calendar-day {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  border: none;
  border-radius: 8px;
  background: transparent;
  font-size: 11.5px;
  color: var(--text);
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  transition: background 0.16s ease, color 0.16s ease;
}

.calendar-day:hover {
  background: var(--primary-soft);
  color: var(--primary);
}

.calendar-day.weekend:not(.today) {
  color: #bf7b58;
}

.calendar-day.other {
  color: #c3cbd8;
}

.calendar-day.has:not(.today) {
  font-weight: 600;
}

.calendar-day.today {
  background: transparent;
  color: var(--primary);
  font-weight: 600;
}

.calendar-day.today .day-number {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 8px;
  background: linear-gradient(135deg, #5b95f8, #2f6fed);
  color: #fff;
  box-shadow: 0 4px 10px rgba(47, 111, 237, 0.3);
}

.day-number {
  position: relative;
  line-height: 1;
}

.day-dot {
  flex: none;
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: var(--primary);
  opacity: 0.55;
}

/* 今日已用蓝色方块高亮，不再叠加圆点 */
.calendar-day.today .day-dot {
  display: none;
}

.calendar-compact {
  padding: 4px 8px;
}

.short .calendar-head {
  margin-bottom: 2px;
}

.short .calendar-head .mini-btn {
  height: 19px;
  min-width: 19px;
}

.short .calendar-weekdays {
  padding-bottom: 2px;
  font-size: 9px;
}

.short .calendar-days {
  margin-top: 2px;
  gap: 1px;
  grid-auto-rows: minmax(15px, 1fr);
}

.short .calendar-day {
  gap: 1px;
  font-size: 10px;
}

.short .calendar-day.today .day-number {
  width: 18px;
  height: 18px;
  border-radius: 6px;
}

.short .day-dot {
  width: 3px;
  height: 3px;
}

/* ---------------- 事件 / 日志 ---------------- */
.event-panel,
.log-panel {
  height: 100%;
  display: flex;
  flex-direction: column;
  gap: 4px;
  overflow: auto;
}

.event-line {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 6px;
  border-radius: 6px;
  transition: background var(--transition);
}

.event-line:hover {
  background: var(--panel-soft);
}

.event-line.clickable {
  cursor: pointer;
}

.event-line.disabled {
  opacity: 0.5;
}

.event-time {
  font-size: 11px;
  color: var(--primary);
  flex: none;
}

.event-info {
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: 1;
}

.event-name {
  font-size: 12px;
}

.event-meta {
  font-size: 10px;
  color: var(--text-3);
}

.event-buttons {
  display: flex;
  gap: 3px;
  flex: none;
  opacity: 0;
  transition: opacity var(--transition);
}

.event-line:hover .event-buttons {
  opacity: 1;
}

.log-line {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 6px;
  border-bottom: 1px dashed rgba(228, 231, 236, 0.8);
}

.log-time {
  font-size: 11px;
  color: var(--text-3);
  flex: none;
}

.log-title {
  flex: 1;
  min-width: 0;
  font-size: 12px;
}

/* ---------------- 服务器 ---------------- */
.server-card {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  gap: 6px;
}

.terminal {
  flex: 1;
  min-height: 0;
  padding: 6px 8px;
  border-radius: 7px;
  background: #101820;
  color: #d5e0ea;
  overflow: auto;
  cursor: text;
}

.terminal-text {
  margin: 0;
  font-family: "Cascadia Mono", Consolas, monospace;
  font-size: 11.5px;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-all;
  user-select: text;
}

.terminal-placeholder {
  font-size: 11px;
  color: #5f7285;
  padding: 6px 2px;
}

.command-row-wrap {
  position: relative;
  flex: none;
}

.command-row {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: none;
  height: 28px;
  padding: 0 8px;
  border: 1px solid var(--border-strong);
  border-radius: 7px;
  background: #fff;
}

.completion-popup {
  position: absolute;
  left: 0;
  right: 0;
  bottom: calc(100% + 6px);
  z-index: 30;
  max-height: 190px;
  overflow: auto;
  padding: 4px;
  border: 1px solid var(--border-strong);
  border-radius: 9px;
  background: #fff;
  box-shadow: 0 14px 32px rgba(15, 23, 42, 0.2);
}

.completion-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 5px 7px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--text);
  font-family: inherit;
  text-align: left;
  cursor: pointer;
}

.completion-item.active,
.completion-item:hover {
  background: var(--primary-soft);
}

.completion-badge {
  flex: none;
  min-width: 32px;
  padding: 1px 4px;
  border-radius: 4px;
  background: var(--panel-soft);
  color: var(--text-3);
  font-size: 9.5px;
  text-align: center;
}

.completion-badge.dir {
  color: #b7791f;
  background: rgba(180, 121, 31, 0.1);
}

.completion-badge.command {
  color: var(--primary);
  background: rgba(47, 111, 237, 0.1);
}

.completion-label {
  flex: 1;
  min-width: 0;
  font-size: 11.5px;
  font-family: "Cascadia Mono", Consolas, monospace;
}

.prompt {
  font-family: "Cascadia Mono", Consolas, monospace;
  font-size: 12px;
  color: var(--primary);
}

.command-input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  font-family: "Cascadia Mono", Consolas, monospace;
  font-size: 12px;
}

.command-input:disabled {
  color: var(--text-3);
}

.server-popover {
  width: min(340px, calc(100vw - 32px));
  max-height: calc(100vh - 40px);
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px;
  background: #fff;
  border: 1px solid var(--border);
  border-radius: 12px;
  box-shadow: var(--shadow-lg);
  animation: modal-in 240ms var(--ease-spring) both;
}

.server-key {
  height: auto !important;
  min-height: 84px;
  padding: 6px 8px;
  resize: vertical;
  font-family: "Cascadia Mono", Consolas, monospace;
  font-size: 11px !important;
  line-height: 1.4;
}

.popover-title {
  font-size: 12px;
  font-weight: 600;
}

.popover-row {
  display: grid;
  grid-template-columns: 80px minmax(0, 1fr);
  gap: 8px;
}

.server-popover .input {
  height: 28px;
  font-size: 12px;
}

/* ---------------- 通用数据展示 ---------------- */
.usage-panel {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 8px;
  height: 100%;
}

.usage-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.usage-row .stat-label {
  width: 72px;
}

.usage-row .progress {
  flex: 1;
}

.big-value {
  font-size: clamp(20px, 2.4vw, 30px);
  font-weight: 600;
  line-height: 1.1;
}

.sub-value {
  font-size: 11px;
  color: var(--text-2);
}

.network-panel,
.uptime-panel {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 8px;
  height: 100%;
}

.network-ip {
  font-size: clamp(16px, 2vw, 22px);
  font-weight: 600;
  color: var(--primary);
}

.network-meta {
  font-size: 11px;
  color: var(--text-2);
}

.uptime-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.uptime-value {
  font-size: 13px;
}

.today-panel {
  display: flex;
  align-items: center;
  gap: 12px;
  height: 100%;
  min-height: 0;
}

.today-count {
  font-size: 30px;
  font-weight: 600;
  color: var(--primary);
  line-height: 1;
  flex: none;
}

.today-count .unit {
  font-size: 11px;
  color: var(--text-2);
  margin-left: 2px;
}

.today-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1;
  overflow: hidden;
}

.today-line {
  display: flex;
  gap: 6px;
  font-size: 11px;
  color: var(--text-2);
}

.today-line .mono {
  color: var(--primary);
  flex: none;
}

.metric-panel {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}

.metric-value {
  font-size: clamp(18px, 2.2vw, 26px);
  font-weight: 600;
  line-height: 1.1;
}

.metric-spark {
  flex: 1;
  margin-top: 4px;
}

/* 小卡片紧凑排版 */
.ionly-card.small .card-body {
  padding: 6px 9px;
}

.ionly-card.small .stat-label {
  width: 58px;
  font-size: 10px;
}

.empty {
  height: 100%;
  min-height: 0;
  font-size: 12px;
}

@keyframes menu-in {
  from {
    opacity: 0;
    transform: translateY(-4px) scale(0.98);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

/* ==================== 卡片视觉与排版优化 ==================== */
.ionly-card {
  border: 1px solid #e3e8f2;
  border-radius: 14px;
  background: linear-gradient(180deg, #ffffff 0%, #fcfdff 100%);
  box-shadow: 0 1px 2px rgba(16, 24, 40, 0.04), 0 12px 24px -22px rgba(16, 24, 40, 0.45);
  transition: border-color 0.18s ease, box-shadow 0.18s ease, transform 0.18s ease;
  animation: only-card-in 300ms cubic-bezier(0.22, 0.68, 0.3, 1) backwards;
  container-type: inline-size;
}

.ionly-card:hover {
  transform: translateY(-1px);
  border-color: rgba(47, 111, 237, 0.3);
  box-shadow: 0 2px 4px rgba(16, 24, 40, 0.04), 0 16px 28px -20px rgba(47, 111, 237, 0.35);
}

@keyframes only-card-in {
  from {
    opacity: 0;
    transform: translateY(8px) scale(0.995);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

.card-head {
  height: 30px;
  padding: 0 12px;
  border-bottom: 1px solid #eaeff7;
  background: linear-gradient(180deg, #ffffff 0%, #f8faff 100%);
}

.ionly-card.compact .card-head {
  height: 25px;
  padding: 0 9px;
}

.title-text {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  font-weight: 600;
  color: #344054;
  letter-spacing: 0.2px;
}

.title-text::before {
  content: "";
  width: 3px;
  height: 11px;
  border-radius: 3px;
  background: linear-gradient(180deg, #6ba1ff, #2f6fed);
}

.ionly-card.compact .title-text {
  font-size: 11.5px;
}

.ionly-card.compact .title-text::before {
  height: 9px;
}

.head-sub {
  padding: 1px 6px;
  border-radius: 5px;
  background: #f2f5fa;
  font-size: 10px;
  color: var(--text-3);
}

.head-actions .mini-btn {
  height: 20px;
  border-radius: 6px;
}

.card-body {
  padding: 9px 12px 10px;
}

.ionly-card.compact .card-body {
  padding: 7px 10px;
}

/* ---------------- 系统信息 ---------------- */
.system-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  height: 100%;
  min-height: 0;
}

.system-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  grid-auto-rows: minmax(24px, 1fr);
  align-content: stretch;
  gap: 1px 22px;
  flex: 1;
  min-height: 0;
  overflow: auto;
}

.system-item {
  gap: 8px;
  padding: 3px 0;
  border-bottom: 1px dashed #edf1f7;
}

.stat-label {
  width: auto;
  flex: none;
  font-size: 11px;
  color: var(--text-3);
}

.stat-value {
  font-size: 12px;
  font-weight: 500;
  color: #1f2a3d;
}

.system-usage {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(118px, 1fr));
  gap: 6px 16px;
  flex: none;
  padding-top: 7px;
  border-top: 1px solid #edf1f7;
}

.usage-item {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.usage-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px;
  font-size: 10.5px;
  color: var(--text-3);
}

.usage-value {
  font-size: 12px;
  font-weight: 600;
  color: var(--text);
  font-variant-numeric: tabular-nums;
}

.usage-track {
  height: 6px;
  border-radius: 999px;
  background: #eef2f8;
  overflow: hidden;
}

.usage-fill {
  height: 100%;
  border-radius: 999px;
  transition: width 0.45s cubic-bezier(0.4, 0, 0.2, 1);
}

.usage-fill.cpu {
  background: linear-gradient(90deg, #6ba1ff, #2f6fed);
}

.usage-fill.memory {
  background: linear-gradient(90deg, #4ade80, #10b981);
}

.usage-detail {
  font-size: 9.5px;
  color: var(--text-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* ---------------- 时钟 ---------------- */
.clock {
  gap: 2px;
}

.clock-time {
  font-size: clamp(24px, 3.2vw, 38px);
  font-weight: 700;
  letter-spacing: 1px;
  line-height: 1.05;
}

.ionly-card.is-clock-slot .clock-time {
  font-size: clamp(20px, 2.6vw, 30px);
}

.clock-date {
  font-size: 11px;
}

/* ---------------- 事件 / 日志 ---------------- */
.event-panel,
.log-panel {
  gap: 2px;
}

.event-line {
  gap: 10px;
  padding: 5px 7px;
  border-left: 2px solid transparent;
  border-radius: 7px;
  transition: background 0.16s ease, border-color 0.16s ease;
}

.event-line.today {
  border-left-color: var(--primary);
  background: linear-gradient(90deg, rgba(47, 111, 237, 0.06), rgba(47, 111, 237, 0) 72%);
}

.event-line:hover {
  background: #f4f7fd;
}

.event-line.disabled {
  opacity: 0.55;
}

.event-time {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 1px;
  min-width: 38px;
  font-size: 11.5px;
  font-weight: 600;
  color: #2f6fed;
  line-height: 1.2;
}

.today-tag {
  padding: 0 3px;
  border-radius: 4px;
  background: var(--primary);
  color: #fff;
  font-size: 9px;
  font-weight: 500;
  line-height: 12px;
}

.event-name {
  font-size: 12px;
  font-weight: 500;
  color: #1f2a3d;
}

.event-meta {
  font-size: 9.5px;
  color: var(--text-3);
}

.event-buttons {
  opacity: 0.35;
}

.event-line:hover .event-buttons {
  opacity: 1;
}

.event-buttons .mini-btn {
  height: 19px;
  padding: 0 6px;
  font-size: 10px;
}

.log-line {
  gap: 8px;
  padding: 5px 7px;
  border-bottom: 1px dashed #eef2f8;
  border-radius: 6px;
  transition: background 0.16s ease;
}

.log-line:hover {
  background: #f7faff;
}

.log-line.clickable {
  cursor: pointer;
}

.log-line.clickable:active {
  background: #eef4ff;
}

.log-dot {
  width: 6px;
  height: 6px;
  flex: none;
  border-radius: 50%;
  background: #10b981;
  box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.12);
}

.log-dot.manual {
  background: #2f6fed;
  box-shadow: 0 0 0 3px rgba(47, 111, 237, 0.12);
}

.log-dot.condition {
  background: #d97706;
  box-shadow: 0 0 0 3px rgba(217, 119, 6, 0.12);
}

.log-time {
  min-width: 42px;
  font-size: 10.5px;
  color: var(--text-3);
  font-variant-numeric: tabular-nums;
}

.log-title {
  font-size: 11.5px;
  color: #1f2a3d;
}

.log-badge {
  flex: none;
  height: 17px;
  padding: 0 6px;
  border: 1px solid transparent;
  border-radius: 5px;
  font-size: 9.5px;
  line-height: 15px;
}

.log-badge.auto {
  color: #0f9d67;
  border-color: rgba(16, 185, 129, 0.22);
  background: rgba(16, 185, 129, 0.1);
}

.log-badge.manual {
  color: #2f6fed;
  border-color: rgba(47, 111, 237, 0.2);
  background: rgba(47, 111, 237, 0.08);
}

.log-badge.condition {
  color: #b45309;
  border-color: rgba(217, 119, 6, 0.22);
  background: rgba(217, 119, 6, 0.1);
}

/* ---------------- 网速 / 进程 / 电池 / 历史趋势 ---------------- */
.netspeed-panel {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 10px;
  height: 100%;
}

.netspeed-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--panel-soft);
}

.netspeed-arrow {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border-radius: 8px;
  font-size: 14px;
  font-weight: 700;
  flex: none;
}

.netspeed-row.down .netspeed-arrow {
  color: #16a34a;
  background: rgba(22, 163, 74, 0.12);
}

.netspeed-row.up .netspeed-arrow {
  color: #2f6fed;
  background: rgba(47, 111, 237, 0.12);
}

.netspeed-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.netspeed-value {
  font-size: 15px;
  font-weight: 600;
  color: var(--text);
}

.process-panel {
  display: flex;
  flex-direction: column;
  gap: 4px;
  height: 100%;
  overflow-y: auto;
}

.process-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 8px;
  border-radius: 6px;
  font-size: 12px;
  background: var(--panel-soft);
}

.process-name {
  flex: 1;
  min-width: 0;
  font-weight: 600;
  color: var(--text);
}

.process-pid {
  width: 46px;
  text-align: right;
  color: var(--text-3);
  font-size: 11px;
  flex: none;
}

.process-cpu {
  width: 46px;
  text-align: right;
  color: #d97706;
  font-weight: 600;
  flex: none;
}

.process-mem {
  width: 64px;
  text-align: right;
  color: var(--text-2);
  font-size: 11px;
  flex: none;
}

.process-kill {
  flex: none;
}

.battery-panel {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 10px;
  height: 100%;
}

.battery-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.battery-percent {
  font-size: 28px;
  font-weight: 700;
  color: var(--text);
  line-height: 1;
}

.battery-status {
  font-size: 12px;
  color: var(--text-2);
}

.battery-status.charging {
  color: #16a34a;
}

.battery-fill.charging {
  background: linear-gradient(90deg, #16a34a, #34d399);
}

.battery-fan {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-top: 8px;
  border-top: 1px solid var(--border);
  font-size: 12px;
  color: var(--text-2);
}

.history-panel {
  display: flex;
  flex-direction: column;
  gap: 8px;
  height: 100%;
  min-height: 0;
}

.history-card {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--panel-soft);
}

.history-card-head,
.history-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.history-avg {
  font-size: 12px;
  font-weight: 600;
  color: var(--primary);
}

.history-spark {
  min-height: 42px;
}

.history-foot {
  font-size: 11px;
}

.history-open {
  flex: none;
  align-self: flex-start;
}

/* ---------------- 小卡片数据展示 ---------------- */
.usage-panel {
  gap: 7px;
}

.usage-panel .progress {
  height: 8px;
  border-radius: 999px;
  background: #eef2f8;
}

.usage-panel .progress-fill {
  border-radius: 999px;
  background: linear-gradient(90deg, #6ba1ff, #2f6fed);
}

.big-value {
  font-size: clamp(19px, 2.3vw, 28px);
  font-weight: 700;
  letter-spacing: -0.2px;
  color: #1f2a3d;
}

.sub-value {
  font-size: 10.5px;
  color: var(--text-3);
}

.network-ip {
  padding: 2px 8px;
  align-self: flex-start;
  border-radius: 6px;
  background: rgba(47, 111, 237, 0.08);
  font-size: clamp(15px, 1.9vw, 20px);
}

.network-meta {
  font-size: 10.5px;
  color: var(--text-3);
}

.uptime-panel {
  gap: 7px;
}

.uptime-row {
  padding-bottom: 6px;
  border-bottom: 1px dashed #edf1f7;
}

.uptime-row:last-child {
  padding-bottom: 0;
  border-bottom: none;
}

.uptime-value {
  font-size: 12.5px;
  font-weight: 600;
}

.today-panel {
  gap: 10px;
}

.today-count {
  display: flex;
  align-items: baseline;
  justify-content: center;
  min-width: 54px;
  padding: 8px 6px;
  border-radius: 12px;
  background: linear-gradient(135deg, rgba(47, 111, 237, 0.12), rgba(47, 111, 237, 0.04));
  font-size: 24px;
  font-weight: 700;
  line-height: 1;
}

.today-line {
  align-items: baseline;
  gap: 6px;
  font-size: 10.5px;
}

.today-line .mono {
  font-weight: 600;
}

/* ---------------- 主机信息 / 显卡 / 下一事件 / 版本 ---------------- */
.host-panel,
.gpu-panel,
.next-panel,
.version-panel {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 6px;
  height: 100%;
  min-height: 0;
}

.host-name {
  font-size: clamp(15px, 1.8vw, 20px);
  font-weight: 700;
  letter-spacing: -0.2px;
  color: #1f2a3d;
}

.host-ip {
  align-self: flex-start;
  max-width: 100%;
  padding: 2px 8px;
  border-radius: 6px;
  background: rgba(47, 111, 237, 0.08);
  color: var(--primary);
  font-size: 11px;
  line-height: 1.4;
}

.host-tags {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}

.host-tag {
  min-width: 0;
  max-width: 100%;
  padding: 1px 7px;
  border: 1px solid #e6ecf7;
  border-radius: 999px;
  background: #f7f9fd;
  color: var(--text-3);
  font-size: 9.5px;
  line-height: 15px;
  white-space: nowrap;
}

.gpu-model {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  font-size: 11.5px;
  font-weight: 600;
  line-height: 1.35;
  color: #1f2a3d;
}

.gpu-metrics {
  display: flex;
  gap: 6px;
}

.gpu-chip {
  flex: 1;
  min-width: 0;
  padding: 4px 6px;
  border-radius: 8px;
  font-size: 11px;
  font-weight: 600;
  text-align: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.gpu-chip.freq {
  background: rgba(124, 92, 240, 0.1);
  color: #6d4ce0;
}

.gpu-chip.temp {
  background: rgba(209, 73, 91, 0.1);
  color: #c33b50;
}

.next-count {
  font-size: clamp(17px, 2vw, 24px);
  font-weight: 700;
  letter-spacing: 0.5px;
  line-height: 1;
  color: var(--primary);
  font-variant-numeric: tabular-nums;
}

.next-title {
  font-size: 11.5px;
  font-weight: 600;
  color: #1f2a3d;
}

.next-meta {
  font-size: 9.5px;
  color: var(--text-3);
}

.next-empty {
  font-size: 11px;
  color: var(--text-3);
  text-align: center;
}

.version-main {
  font-size: clamp(17px, 2vw, 24px);
  font-weight: 700;
  letter-spacing: -0.2px;
  line-height: 1;
  color: #1f2a3d;
}

.version-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.version-chips span {
  padding: 1px 6px;
  border-radius: 5px;
  background: #f2f5fa;
  color: var(--text-3);
  font-size: 9.5px;
  line-height: 15px;
  white-space: nowrap;
}

.metric-value {
  font-weight: 700;
  letter-spacing: -0.3px;
}

/* ---------------- 快捷命令 ---------------- */
.commands-panel {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  grid-template-rows: repeat(2, minmax(0, 1fr));
  gap: 6px;
  height: 100%;
  min-height: 0;
}

.cmd-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  min-width: 0;
  min-height: 0;
  padding: 4px 6px;
  border: 1px solid #e3eaf5;
  border-radius: 9px;
  background: linear-gradient(180deg, #ffffff, #f8faff);
  color: #1f2a3d;
  font-family: inherit;
  cursor: pointer;
  transition: border-color 0.18s ease, background 0.18s ease, transform 0.18s ease, box-shadow 0.18s ease;
}

.cmd-btn:hover:not(:disabled) {
  border-color: rgba(47, 111, 237, 0.45);
  background: rgba(47, 111, 237, 0.06);
  box-shadow: 0 4px 12px -8px rgba(47, 111, 237, 0.7);
  transform: translateY(-1px);
}

.cmd-btn:active:not(:disabled) {
  transform: scale(0.97);
}

.cmd-btn:disabled {
  cursor: default;
}

.cmd-btn.empty {
  border-style: dashed;
  background: #fafcff;
  color: var(--text-3);
}

.cmd-btn.running {
  border-color: var(--primary);
  background: rgba(47, 111, 237, 0.08);
}

.cmd-btn-label {
  max-width: 100%;
  font-size: 11.5px;
  font-weight: 600;
  line-height: 1.2;
}

.cmd-btn-meta {
  font-size: 9.5px;
  color: var(--text-3);
}

.cmd-btn:not(.empty) .cmd-btn-meta {
  color: var(--primary);
}

.command-result {
  position: absolute;
  left: 12px;
  right: 12px;
  bottom: 8px;
  z-index: 4;
  padding: 4px 8px;
  border-radius: 7px;
  background: rgba(16, 185, 129, 0.12);
  border: 1px solid rgba(16, 185, 129, 0.25);
  color: #0f7a55;
  font-size: 10px;
  line-height: 1.3;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  animation: menu-in 200ms ease both;
}

.command-result.error {
  background: rgba(239, 68, 68, 0.1);
  border-color: rgba(239, 68, 68, 0.25);
  color: #b91c1c;
}

.command-popover {
  width: min(560px, calc(100vw - 32px));
  max-height: calc(100vh - 80px);
  overflow: auto;
}

.command-edit-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.command-edit-head .command-add-step {
  flex: none;
}

.command-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.command-list-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--panel-soft);
  color: var(--text);
  font-family: inherit;
  text-align: left;
  cursor: pointer;
  transition: border-color 200ms ease, background 200ms ease, transform 200ms ease;
}

.command-list-item:hover {
  border-color: rgba(47, 111, 237, 0.32);
  background: rgba(47, 111, 237, 0.05);
  transform: translateX(2px);
}

.command-list-label {
  flex: none;
  max-width: 130px;
  font-size: 12.5px;
  font-weight: 600;
}

.command-list-summary {
  flex: 1;
  min-width: 0;
  font-size: 11px;
  color: var(--text-3);
}

.command-list-arrow {
  flex: none;
  color: var(--text-3);
  font-size: 16px;
  line-height: 1;
}

.command-label-input {
  height: 32px;
  font-size: 12.5px;
}

.command-steps {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.command-step-row {
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 7px 8px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--panel-soft);
  transition: border-color 0.16s ease, background 0.16s ease;
}

.command-step-row:hover {
  border-color: var(--border-strong);
}

.command-step-drag {
  flex: none;
  width: 14px;
  height: 24px;
  margin-top: 3px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-3);
  font-size: 11px;
  line-height: 16px;
  letter-spacing: -2px;
  text-align: center;
  cursor: grab;
  user-select: none;
  transition: color 0.16s ease;
}

.command-step-drag:hover {
  color: var(--primary);
}

.command-step-drag:active {
  cursor: grabbing;
}

.command-step-drag.disabled {
  opacity: 0.3;
  cursor: default;
  pointer-events: none;
}

.command-step-row.dragging {
  opacity: 0.45;
}

.command-step-row.drag-over {
  background: rgba(47, 111, 237, 0.05);
  border-radius: 8px;
}

.command-step-row.drag-over::before {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  top: -4px;
  height: 2px;
  border-radius: 2px;
  background: var(--primary);
}

.command-step-index {
  flex: none;
  width: 24px;
  height: 24px;
  margin-top: 3px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 7px;
  background: var(--primary-soft);
  color: var(--primary);
  font-size: 11px;
  font-weight: 600;
}

.command-step-row :deep(.action-input) {
  flex: 1;
  min-width: 0;
}

.command-step-remove {
  flex: none;
  width: 24px;
  height: 24px;
  margin-top: 3px;
  font-size: 11px;
}

.command-step-row :deep(.action-type),
.command-step-row :deep(.action-value .input),
.command-step-row :deep(.action-extra .input) {
  height: 30px;
  font-size: 12px;
}

.command-step-row :deep(.action-pick) {
  height: 30px;
}

.command-add-step {
  flex: none;
}

.command-config-row .input {
  height: 28px;
  font-size: 12px;
}

.command-input-field {
  font-family: "Cascadia Mono", Consolas, monospace;
}

.card-body {
  position: relative;
}

/* 空白卡片 */
.empty {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  border: 1px dashed #e1e7f0;
  border-radius: 10px;
  background: repeating-linear-gradient(135deg, #fbfcfe 0 8px, #f7f9fd 8px 16px);
  color: var(--text-3);
  font-size: 11.5px;
}

/* ---------------- CPU 与温度 / 磁盘与分区 / 今日事件与统计 ---------------- */
.cpu-panel,
.disk-panel,
.today-panel {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}

.cpu-panel {
  justify-content: center;
  gap: 6px;
}

.cpu-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.cpu-usage {
  font-size: clamp(19px, 2.3vw, 28px);
  font-weight: 700;
  color: #1f2a3d;
  line-height: 1;
}

.cpu-cores {
  font-size: 11px;
  color: var(--text-3);
}

.cpu-model {
  font-size: 11px;
  color: var(--text-2);
}

.cpu-panel .progress {
  height: 7px;
  background: #eef2f8;
}

.cpu-chips {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 5px;
}

.cpu-chip {
  min-width: 0;
  padding: 3px 6px;
  border-radius: 7px;
  font-size: 10px;
  font-weight: 600;
  text-align: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.cpu-chip.freq {
  background: rgba(47, 111, 237, 0.1);
  color: #2f6fed;
}

.cpu-chip.cpu-temp,
.cpu-chip.gpu-temp {
  background: rgba(224, 102, 58, 0.1);
  color: #c9542d;
}

.cpu-chip.cool {
  background: rgba(22, 163, 74, 0.1);
  color: #15803d;
}

.cpu-chip.warm {
  background: rgba(217, 119, 6, 0.12);
  color: #b45309;
}

.cpu-chip.hot {
  background: rgba(220, 38, 38, 0.12);
  color: #b91c1c;
}

.cpu-chip.fan {
  background: #f2f5fa;
  color: var(--text-2);
}

.disk-panel {
  gap: 6px;
}

.disk-summary {
  display: flex;
  flex-direction: column;
  gap: 4px;
  flex: none;
}

.disk-summary-line {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.disk-percent {
  font-size: 13px;
  font-weight: 700;
  color: #1f2a3d;
}

.disk-panel .progress {
  height: 7px;
  background: #eef2f8;
}

.disk-drives {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.drive-item {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 5px 7px;
  border: 1px solid var(--border);
  border-radius: 7px;
  background: var(--panel-soft);
}

.drive-head {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.drive-name {
  flex: none;
  font-size: 11px;
  font-weight: 600;
  color: #1f2a3d;
}

.drive-usage {
  flex: none;
  margin-left: auto;
  font-size: 10.5px;
  color: var(--text-2);
}

.drive-meta {
  min-width: 0;
  font-size: 10px;
  color: var(--text-3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.drive-item .progress {
  height: 5px;
  background: #eef2f8;
}

.drive-item .progress-fill.warn {
  background: linear-gradient(90deg, #f59e0b, #ef4444);
}

.today-panel {
  gap: 6px;
}

.today-main {
  display: flex;
  align-items: center;
  gap: 12px;
  flex: 1;
  min-height: 0;
}

.today-stats {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  flex: none;
  padding-top: 4px;
  border-top: 1px dashed #edf1f7;
  font-size: 9.5px;
  color: var(--text-3);
  white-space: nowrap;
}

.today-stats b {
  color: #1f2a3d;
  font-weight: 600;
}

.ionly-card.small .cpu-panel {
  gap: 4px;
}

.ionly-card.small .cpu-model {
  display: none;
}

.ionly-card.small .cpu-chip {
  padding: 2px 4px;
  font-size: 9.5px;
}

.ionly-card.small .disk-drives .drive-meta {
  display: none;
}

/* ---------------- 中/大卡片增强展示 ---------------- */
.usage-large {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: repeat(3, minmax(0, 1fr));
  gap: 8px;
  height: 100%;
  min-height: 0;
  overflow: hidden;
}

.usage-tile {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  min-height: 0;
  padding: 8px 12px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--panel-soft);
  overflow: hidden;
}

.usage-tile-left {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 3px;
  flex: none;
  width: clamp(78px, 22%, 120px);
  min-width: 0;
}

.usage-tile-label {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  font-size: 11px;
  font-weight: 600;
  color: var(--text-2);
}

.usage-tile-name {
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.usage-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex: none;
}

.usage-tile-value {
  flex: none;
  font-size: clamp(18px, 2vw, 26px);
  font-weight: 700;
  line-height: 1.05;
  color: #1f2a3d;
  white-space: nowrap;
}

.usage-tile-mid {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 6px;
}

.usage-tile .progress {
  height: 9px;
  border-radius: 999px;
  background: #eef2f8;
}

.usage-tile .progress-fill {
  border-radius: 999px;
}

.usage-tile .progress-fill.cpu {
  background: linear-gradient(90deg, #6ba1ff, #2f6fed);
}

.usage-tile .progress-fill.memory {
  background: linear-gradient(90deg, #34d399, #16a34a);
}

.usage-tile .progress-fill.disk {
  background: linear-gradient(90deg, #fbbf24, #f59e0b);
}

.usage-tile .progress {
  flex: none;
}

.usage-tile-chart {
  flex: none;
  width: clamp(56px, 20%, 96px);
  height: 100%;
  max-height: 64px;
  min-height: 24px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  overflow: hidden;
}

.usage-tile-chart .spark {
  display: block;
  width: 100%;
  height: 100%;
  min-height: 0;
  margin: 0;
}

.usage-tile-placeholder {
  font-size: 9.5px;
  color: var(--text-3);
  text-align: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.usage-tile-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
  font-size: 10px;
  color: var(--text-3);
}

.usage-tile-detail {
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.usage-tile-peak {
  flex: none;
  white-space: nowrap;
}

.netspeed-large {
  display: flex;
  flex-direction: column;
  gap: 8px;
  height: 100%;
  min-height: 0;
}

.netspeed-large-head {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  flex: none;
}

.netspeed-stat {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  padding: 8px 10px;
  border: 1px solid var(--border);
  border-radius: 9px;
  background: var(--panel-soft);
}

.netspeed-stat-label {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  color: var(--text-2);
}

.netspeed-stat .netspeed-arrow {
  width: 20px;
  height: 20px;
  border-radius: 6px;
  font-size: 12px;
}

.netspeed-stat.down .netspeed-arrow {
  color: #16a34a;
  background: rgba(22, 163, 74, 0.12);
}

.netspeed-stat.up .netspeed-arrow {
  color: #2f6fed;
  background: rgba(47, 111, 237, 0.12);
}

.netspeed-big {
  font-size: clamp(18px, 2vw, 26px);
  font-weight: 700;
  line-height: 1.1;
  color: #1f2a3d;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.netspeed-chart {
  flex: 1;
  min-height: 56px;
  display: flex;
  flex-direction: column;
  padding: 8px 10px;
  border: 1px solid var(--border);
  border-radius: 9px;
  background: var(--panel-soft);
}

.netspeed-chart .spark {
  width: 100%;
  height: 100%;
  min-height: 40px;
  margin: 0;
}

.netspeed-chart .empty {
  flex: 1;
  min-height: 40px;
  border: none;
  background: transparent;
  font-size: 11px;
  color: var(--text-3);
}

.netspeed-foot {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  flex: none;
  font-size: 11px;
  color: var(--text-3);
}

.netspeed-legend.down {
  color: #16a34a;
}

.netspeed-legend.up {
  color: #2f6fed;
}

.head-link {
  padding: 0 4px;
  border: none;
  background: transparent;
  color: var(--text-3);
  font-family: inherit;
  font-size: 10.5px;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
  transition: color 0.15s ease;
}

.head-link:hover {
  color: var(--primary);
}

.history-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  grid-template-rows: repeat(2, minmax(0, 1fr));
  gap: 8px;
  flex: 1;
  min-height: 0;
}

.history-grid .history-card {
  min-width: 0;
  min-height: 0;
  gap: 4px;
  padding: 8px 10px;
}

.history-grid .history-card-head .stat-label {
  font-size: 10.5px;
}

.history-grid .history-spark {
  min-height: 26px;
}

.history-grid .history-foot {
  font-size: 10px;
}

.history-card-empty {
  flex: 1;
  min-height: 26px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 10.5px;
  color: var(--text-3);
}

@container (max-width: 460px) {
  .usage-large {
    gap: 6px;
  }

  .usage-tile {
    padding: 6px 9px;
    gap: 8px;
  }

  .usage-tile-left {
    width: clamp(68px, 22%, 96px);
  }

  .usage-tile-value {
    font-size: 18px;
  }

  .usage-tile-chart {
    width: 56px;
  }

  .usage-tile-peak {
    display: none;
  }
}

@container (max-width: 330px) {
  .system-grid {
    grid-template-columns: 1fr;
  }

  .usage-tile {
    padding: 5px 7px;
    gap: 6px;
  }

  .usage-tile-left {
    width: 66px;
  }

  .usage-tile-value {
    font-size: 16px;
  }

  .usage-tile-label {
    font-size: 10px;
  }

  .usage-tile-chart {
    width: 44px;
  }
}

</style>
